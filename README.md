# Catalog Image Batch

An offline tool to resize, convert, and rename product photos and export a batch ZIP.
There is also a separate original-size audit that reports files with either edge below
500 pixels and exports a CSV. It does not certify approval by a marketplace.

## Start

Extract the full folder, then open `dist/index.html` in a desktop browser.
Try the sample photos or select your own JPEG, PNG, or WebP files. No install or
account is required to use the app. Image processing and downloads are local.

The resize tool handles up to 30 images per batch, 15 MiB per file, 120 MiB total
input, and 100 MiB of export image data. The separate audit accepts up to 40 files,
16 MB each. Preserve originals: exports are re-encoded copies and do not preserve
source animation or metadata. Output depends on browser encoder support.

## Source and tests

The app is plain HTML, CSS, and JavaScript in `dist/`. There is no build step.
Run `node --test tests/*.test.cjs` from this folder. The ZIP unit test uses the
system's `unzip` command. The sample photos are generated in the browser.

## License

Released under the [MIT License](LICENSE).
