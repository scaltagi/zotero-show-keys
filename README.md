# Show Zotero Keys

A lightweight Zotero plugin that exposes internal 8-character key identifiers in the user interface. These keys are normally hidden from users but are useful for scripting, API access, and cross-referencing items and collections.

## Features

### Zotero Keys in Columns

Add "Zotero Key" as a sortable column in the item list. To enable, click the column header, go to **More Columns**, and select **Zotero Key**.

### Zotero Keys in Item Details

Displays the Zotero Key in the details pane of every selected item. The field is read-only to prevent accidental changes.

### Copy Item Key to Clipboard

Right-click any item (or multiple items) in the item list and select **"Copy Zotero Key"** to copy the key(s) to the clipboard.

### Copy Collection Key to Clipboard

Right-click any collection or subcollection in the library tree and select **"Copy Collection Key"** to see the key and copy it to the clipboard.

## Installation

1. Download the latest `.xpi` file from the [Releases](https://github.com/scaltagi/zotero-show-keys/releases) page.
2. In Zotero, go to **Tools → Add-ons → ⚙️ → Install Add-on From File**.
3. Select the downloaded `.xpi` file.

## Compatibility

- Zotero 7+

## Changelog

### 1.1.0

- Added right-click "Copy Collection Key" option for collections and subcollections, displaying the key in the menu label

### 1.0.0

- Initial release with item key column, item detail pane row, and item right-click copy

## License

MIT
