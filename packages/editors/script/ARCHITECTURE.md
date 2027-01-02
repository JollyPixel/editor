# Architecture

## Replacing every match

"Replace all" sends one change per match, so peers' carets and concurrent edits
outside the matches stay where they are. Applying a change copies the whole
text, and rebasing compares every change with each concurrent one. Above 500
matches, `TextSearch.replaceAll` therefore sends a single replacement, from the
first difference to the last.
