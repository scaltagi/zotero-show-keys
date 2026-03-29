/* eslint-disable no-unused-vars */

var _columnDataKey = null;
var _pluginID = null;
var _chromeHandle = null;
var _initialized = false;

function log(msg) {
    try { Cu.reportError("[ShowKeys] " + msg); } catch (e) {}
}

function install() {}

async function startup({ id, version, rootURI }) {
    _pluginID = id;
    log("startup v" + version);

    // Register chrome content and locale mappings (how BBT does it)
    try {
        var aomStartup = Cc["@mozilla.org/addons/addon-manager-startup;1"]
            .getService(Ci.amIAddonManagerStartup);
        var manifestURI = Services.io.newURI(rootURI + "manifest.json");
        _chromeHandle = aomStartup.registerChrome(manifestURI, [
            ["locale", "show-keys", "en-US", "locale/en-US/"],
        ]);
        log("chrome registered");
    } catch (e) {
        log("chrome registration failed: " + e);
    }

    await Zotero.uiReadyPromise;
    var win = Zotero.getMainWindow();
    if (win && !_initialized) {
        await _registerAll(win);
    }
}

async function onMainWindowLoad({ window }) {
    if (!_initialized) {
        await _registerAll(window);
    }
}

async function _registerAll(window) {
    _initialized = true;

    // Load FTL into this window (makes l10nIDs resolve)
    try {
        window.MozXULElement.insertFTLIfNeeded("show-keys.ftl");
        log("FTL loaded");
    } catch (e) {
        log("FTL load failed: " + e);
    }

    // ── Feature 1: Custom column ──
    try {
        _columnDataKey = await Zotero.ItemTreeManager.registerColumn({
            dataKey: "zotero-item-key",
            label: "Zotero Key",
            pluginID: _pluginID,
            dataProvider: (item, _dataKey) => item.key,
            fixedWidth: true,
            width: "80",
            showInColumnPicker: true,
            columnPickerSubMenu: true,
            zoteroPersist: ["width", "hidden", "sortDirection"],
        });
        log("column OK");
    } catch (e) {
        log("column FAILED: " + e);
    }

    // ── Feature 2: Info row in item detail pane ──
    try {
        Zotero.ItemPaneManager.registerInfoRow({
            rowID: "show-keys-item-key",
            pluginID: _pluginID,
            label: { l10nID: "show-keys-item-key-label" },
            position: "afterCreators",
            multiline: false,
            nowrap: true,
            editable: false,
            onGetData: ({ item }) => item.key,
            onItemChange: ({ setEnabled, setEditable }) => {
                setEnabled(true);
                setEditable(false);
            },
        });
        log("info row OK");
    } catch (e) {
        log("info row FAILED: " + e);
    }

    // ── Feature 3: Right-click "Copy Zotero Key" ──
    try {
        var doc = window.document;
        doc.getElementById("show-keys-separator")?.remove();
        doc.getElementById("show-keys-copy-key-menuitem")?.remove();

        var menu = doc.getElementById("zotero-itemmenu");
        if (menu) {
            var sep = doc.createXULElement("menuseparator");
            sep.id = "show-keys-separator";
            menu.appendChild(sep);

            var menuitem = doc.createXULElement("menuitem");
            menuitem.id = "show-keys-copy-key-menuitem";
            menuitem.setAttribute("label", "Copy Zotero Key");

            // Update label with actual key when menu opens
            menu.addEventListener("popupshowing", () => {
                var items = window.ZoteroPane.getSelectedItems();
                if (items && items.length === 1) {
                    menuitem.setAttribute("label",
                        "Copy Zotero Key " + items[0].key);
                } else {
                    menuitem.setAttribute("label", "Copy Zotero Key");
                }
            });

            menuitem.addEventListener("command", () => {
                var items = window.ZoteroPane.getSelectedItems();
                if (!items || items.length === 0) return;
                var keys = items.map((item) => item.key).join("\n");
                var ch = Components.classes["@mozilla.org/widget/clipboardhelper;1"]
                    ?.getService(Components.interfaces.nsIClipboardHelper);
                if (ch) ch.copyString(keys);
            });
            menu.appendChild(menuitem);
            log("context menu OK");
        }
    } catch (e) {
        log("context menu FAILED: " + e);
    }

    // ── Feature 4: Right-click "Copy Collection Key [KEY]" on collections ──
    try {
        var doc = window.document;
        doc.getElementById("show-keys-collection-separator")?.remove();
        doc.getElementById("show-keys-copy-collection-key-menuitem")?.remove();

        var collMenu = doc.getElementById("zotero-collectionmenu");
        if (collMenu) {
            var collSep = doc.createXULElement("menuseparator");
            collSep.id = "show-keys-collection-separator";
            collMenu.appendChild(collSep);

            var collMenuItem = doc.createXULElement("menuitem");
            collMenuItem.id = "show-keys-copy-collection-key-menuitem";
            collMenuItem.setAttribute("label", "Copy Collection Key");

            // Update label with actual key when menu opens
            collMenu.addEventListener("popupshowing", () => {
                var collection = window.ZoteroPane.getSelectedCollection();
                if (collection) {
                    collMenuItem.setAttribute("label",
                        "Copy Collection Key " + collection.key);
                } else {
                    collMenuItem.setAttribute("label", "Copy Collection Key");
                }
            });

            collMenuItem.addEventListener("command", () => {
                var collection = window.ZoteroPane.getSelectedCollection();
                if (!collection) return;
                var ch = Components.classes["@mozilla.org/widget/clipboardhelper;1"]
                    ?.getService(Components.interfaces.nsIClipboardHelper);
                if (ch) ch.copyString(collection.key);
            });
            collMenu.appendChild(collMenuItem);
            log("collection context menu OK");
        }
    } catch (e) {
        log("collection context menu FAILED: " + e);
    }
}

function onMainWindowUnload({ window }) {
    if (_columnDataKey) {
        Zotero.ItemTreeManager.unregisterColumn(_columnDataKey);
        _columnDataKey = null;
    }
    try {
        var doc = window.document;
        doc.getElementById("show-keys-separator")?.remove();
        doc.getElementById("show-keys-copy-key-menuitem")?.remove();
        doc.getElementById("show-keys-collection-separator")?.remove();
        doc.getElementById("show-keys-copy-collection-key-menuitem")?.remove();
        doc.querySelector('[href="show-keys.ftl"]')?.remove();
    } catch (e) {}
    _initialized = false;
}

function shutdown() {
    if (_chromeHandle) {
        _chromeHandle.destruct();
        _chromeHandle = null;
    }
    _pluginID = null;
    _columnDataKey = null;
    _initialized = false;
}

function uninstall() {}
