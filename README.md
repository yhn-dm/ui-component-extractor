# UI Component & Screen Extractor

A Chrome extension (Manifest V3) that lets you **pick an element** on a page and **extract its HTML and computed CSS**. You can copy the result, save it to the extension’s history, or export it as an HTML file.

## What it does

- Click **Select an element** in the popup, then click on the page — the extension captures that element’s HTML and computed styles.
- **Copy** the HTML or CSS to the clipboard.
- **Save** the extraction to the extension’s local history (viewable in the popup and in the gallery).
- **Download** — Export the component as a single HTML file (with embedded styles) to your disk.

Access to the page happens only after you click “Select an element”; nothing is sent to a server. Sensitive fields (e.g. passwords) are stripped from the extraction.

## Project structure

```
ui-component-extractor/
├── manifest.json
├── service-worker.js
├── content/
│   ├── content.js
│   ├── extractor.js
│   └── overlay.css
├── popup/
│   ├── index.html
│   ├── popup.js
│   └── popup.css
├── shared/
│   └── utils.js
└── gallery/
    └── (gallery UI for saved extractions)
```

For Chrome Web Store: single purpose is “extract HTML and styles of a selected element for copy or export.” Use the project’s verification and compliance guides when preparing the listing.
