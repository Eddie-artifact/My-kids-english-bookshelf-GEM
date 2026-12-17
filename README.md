# Kids English Bookshelf

A 100% copyright-free, tablet-friendly English audiobook bookshelf built for GitHub Pages.

## Folder Structure

- `index.html`: Bookshelf home and shared reader interface
- `styles.css`: Responsive tablet/mobile/desktop styling
- `app.js`: Shared reader engine (Web Speech API, Auto-Play, Chinese toggle, Phonics Cards, Dual Quiz)
- `manifest.json`: Enables "Add to Home Screen" full-screen mode on iPad and Android tablets
- `books/catalog.js`: Master list of books shown on the bookshelf
- `books/fox-and-tiger.js`: Book 1 (*The Smart Fox & The Tiger*)

## How to Add a New Book

1. Place the new book data file (e.g., `books/three-little-pigs.js`) inside the `books/` folder.
2. Open `books/catalog.js` and add `"books/three-little-pigs.js"` to `window.BOOK_FILES`.
3. Commit and push to GitHub. Your bookshelf updates automatically!
