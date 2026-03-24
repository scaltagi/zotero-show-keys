# Zotero 8 Plugin Development — Lessons Learned

Notes from building the Show Zotero Keys plugin for Zotero 8.0.4 (March 2026).
Zotero 8 is built on Firefox 140, which introduced breaking changes from the
Firefox 115 base used in Zotero 7.

## Manifest

### `update_url` is required

Zotero 8 rejects XPIs that omit `applications.zotero.update_url` in `manifest.json`.
The error is:

```
Reading manifest: applications.zotero.update_url not provided
Invalid XPI: Error: Extension is invalid
```

The URL does not need to resolve at install time — Zotero only checks it when
polling for updates. Point it at a GitHub raw URL or any placeholder.

### `strict_max_version` and the rapid release cycle

Zotero now ships major versions every 6–10 weeks (8, 9, 10...). Plugins that set
`strict_max_version: "8.0.*"` will break immediately when users update to 9.
Active plugins like Better Notes use `"9.99.99"` or `"9.*"` to stay ahead. The
Zotero team has not yet published official guidance for this.

### Minimum viable manifest

```json
{
    "manifest_version": 2,
    "name": "Plugin Name",
    "version": "1.0.0",
    "description": "...",
    "author": "...",
    "applications": {
        "zotero": {
            "id": "plugin-id@example.org",
            "update_url": "https://example.com/updates.json",
            "strict_min_version": "6.999",
            "strict_max_version": "9.*"
        }
    }
}
```

## Bootstrap Lifecycle

### `onMainWindowLoad` does not fire on install-from-file

When a user installs an XPI via Tools → Add-ons → Install From File, the main
window is already open. `onMainWindowLoad()` only fires for windows that open
*after* `startup()` completes. To handle both cases:

```javascript
async function startup({ id, version, rootURI }) {
    // ... setup ...

    // Handle already-open window (install from file)
    await Zotero.uiReadyPromise;
    var win = Zotero.getMainWindow();
    if (win) {
        await registerUI(win);
    }
}

function onMainWindowLoad({ window }) {
    // Handle windows opened after startup (app launch with plugin installed)
    registerUI(window);
}
```

Use a guard flag to prevent double-registration if both paths fire.

### `console` is not available in bootstrap scope

`console.log()` throws `console is not defined` in bootstrap.js. This crashes
the `install` and `startup` functions, preventing the plugin from loading at all.

Use `Cu.reportError()` instead — it writes to the Error Console (Ctrl+Shift+J):

```javascript
function log(msg) {
    try { Cu.reportError("[MyPlugin] " + msg); } catch (e) {}
}
```

`Zotero.debug()` works but writes to the debug output log, not the Error Console.
You won't see those messages unless you enable Help → Debug Output Logging.

### `Services.scriptloader.loadSubScript()` — fragile in Zotero 8

Loading external .js files via `loadSubScript(rootURI + "file.js")` may fail
silently in Zotero 8. Inline all code in `bootstrap.js` for small plugins,
or use esbuild to bundle TypeScript into a single file.

## Fluent Localization (FTL)

### The `registerInfoRow` label must be an l10nID object

```javascript
// WRONG — throws: Option ["label"] must be object, got string
label: "Zotero Key"

// CORRECT
label: { l10nID: "show-keys-item-key-label" }
```

The column API (`registerColumn`) accepts plain strings for `label`.
The info row API (`registerInfoRow`) requires `{ l10nID: "..." }`.

### FTL registration requires two steps (the Better BibTeX pattern)

Placing `.ftl` files in `locale/en-US/` is necessary but not sufficient.
You must explicitly register them:

**Step 1: Register chrome locale mapping in `startup()`**

```javascript
var aomStartup = Cc["@mozilla.org/addons/addon-manager-startup;1"]
    .getService(Ci.amIAddonManagerStartup);
var manifestURI = Services.io.newURI(rootURI + "manifest.json");
chromeHandle = aomStartup.registerChrome(manifestURI, [
    ["locale", "my-plugin", "en-US", "locale/en-US/"],
]);
```

**Step 2: Load FTL into the window DOM**

```javascript
window.MozXULElement.insertFTLIfNeeded("my-plugin.ftl");
```

**Step 3: Clean up on unload**

```javascript
// In onMainWindowUnload:
window.document.querySelector('[href="my-plugin.ftl"]')?.remove();

// In shutdown:
chromeHandle.destruct();
chromeHandle = null;
```

### `L10nRegistry.sys.mjs` does not exist in Zotero 8

The commonly documented ESM import path fails:

```
Failed to load resource://gre/modules/L10nRegistry.sys.mjs
```

Firefox 140 moved or removed this module. Do not try to import it directly.
Use `aomStartup.registerChrome()` instead (see above).

### `Zotero.Intl.strings` does not feed into Fluent

Setting `Zotero.Intl.strings["my-l10n-id"] = "My Label"` does not make the
string available to the Fluent l10n system. It writes to a different string
table that is not consulted by `registerInfoRow`.

## UI Registration APIs

### `registerColumn` — stable, plain strings OK

```javascript
await Zotero.ItemTreeManager.registerColumn({
    dataKey: "my-column",
    label: "My Column",        // plain string works
    pluginID: pluginID,
    dataProvider: (item) => item.key,
});
```

Auto-removed when plugin is disabled. Users control visibility via column picker.

### `registerInfoRow` — requires l10nID label

```javascript
Zotero.ItemPaneManager.registerInfoRow({
    rowID: "my-row",
    pluginID: pluginID,
    label: { l10nID: "my-l10n-id" },  // must be object
    position: "afterCreators",
    editable: false,
    onGetData: ({ item }) => item.key,
    onItemChange: ({ setEnabled, setEditable }) => {
        setEnabled(true);
        setEditable(false);
    },
});
```

Set `editable: false` and `setEditable(false)` to prevent users from
accidentally modifying read-only values.

### `registerSection` — full DOM control, no l10n needed

If you can't get FTL registration working, `registerSection` is a fallback
that gives you an `onRender` callback with full DOM control:

```javascript
Zotero.ItemPaneManager.registerSection({
    paneID: "my-section",
    pluginID: pluginID,
    header: { l10nID: "placeholder", icon: "chrome://zotero/skin/16/universal/key.svg" },
    sidenav: { l10nID: "placeholder", icon: "chrome://zotero/skin/20/universal/key.svg" },
    onRender: ({ body, item }) => {
        body.textContent = "";
        var div = body.ownerDocument.createElement("div");
        div.textContent = "Key: " + item.key;
        body.appendChild(div);
    },
    onItemChange: ({ setEnabled }) => setEnabled(true),
});
```

This renders as a collapsible section (like Tags or Related), not an inline
info row. Use it when you need custom rendering or can't resolve l10nIDs.

### Context menu items accumulate across reloads

DOM-appended menu items persist across plugin reinstalls within the same
Zotero session. Always remove existing items before adding:

```javascript
doc.getElementById("my-menu-item")?.remove();
// then create and append the new one
```

## Debugging

### Error Console vs Debug Log

| Method | Where it shows | When to use |
|--------|---------------|-------------|
| `Cu.reportError(msg)` | Error Console (Ctrl+Shift+J) | Always — primary debugging tool |
| `Zotero.debug(msg)` | Debug Output (Help → Debug Output Logging) | Verbose tracing |
| `console.log(msg)` | **Crashes in bootstrap.js** | Never use in bootstrap scope |
| `throw new Error(msg)` | Error Console | Proving a code path executes |

### Intentional throw for diagnostics

To verify bootstrap.js is executing at all, add a throw at the top:

```javascript
throw new Error("[MyPlugin] bootstrap is executing");
```

If this message does not appear in the Error Console, the XPI is not loading
(check manifest, check Add-ons manager for disabled state).

## Firefox 140 Breaking Changes (Zotero 8)

- `ChromeUtils.import()` removed — use `ChromeUtils.importESModule()` (but
  many module paths changed or were removed)
- `console` not available in bootstrap scope
- JSM modules must be ESM (`.sys.mjs` extension)
- `L10nRegistry.sys.mjs` not loadable at the documented path
- Bluebird promise library removed
- `addLogin` became `addLoginAsync`

## Reference: Working Plugin Structure

```
my-plugin/
├── manifest.json
├── bootstrap.js
└── locale/
    └── en-US/
        └── my-plugin.ftl
```

Package as XPI: `zip -r my-plugin.xpi manifest.json bootstrap.js locale/`

No build toolchain needed for simple plugins. For TypeScript + hot reload,
use the [zotero-plugin-template](https://github.com/windingwind/zotero-plugin-template).
