# Skooliu development workflow

- “تنسيق أحمد” (Ahmed layout) means compact rows, modest spacing, clear readable labels, and buttons, fields and columns sized to their content. Keep names and values legible. On narrow screens keep wide tables scrollable within their own area and preserve usable touch targets. For vertical section menus follow the System Management sidebar and its collapsible mobile menu. Preserve permissions, keyboard navigation and print layouts.

- “فلتر أحمد” (Ahmed filter) means the shared Arabic search key ahmedFilter. Apply it to both the query and candidate text for new searches on web and mobile, including offline. Fold ة/ه, أ/إ/آ/ٱ/ا, ى/ي and Arabic/Persian digits, ignore vowel marks and tatweel, collapse whitespace and ignore letter case. Never use it as a saved name, record identifier or automatic account link. Keep the server and browser parity tests passing.

- The user has authorized committing and pushing completed, tested project changes to the linked `origin` repository (`https://github.com/bjn3000/Skooliu.git`). Do this at the end of authorized implementation tasks unless the user asks otherwise.
- Work on the local application first. Preserve existing school data, permissions and print behavior unless the task explicitly changes them.
- Before committing, inspect the staged diff and run checks appropriate to the change. Financial, permission, database or authentication changes require relevant automated tests.
- Fetch remote changes before pushing. Never force-push or replace another contributor's commits. Report the pushed branch and commit only after verifying remote success.
- Keep runtime databases, student/financial exports, credentials, backups, output folders and school-specific operational scripts out of Git. Inspect new file types and assets before adding them.
- `.gitignore` intentionally limits the repository to source, tests, blank templates and selected documentation. Add new reusable source files to this policy only after review.
- A Git push stores source changes; it does not itself deploy the school website or synchronize school data. Preserve the existing separate deployment process and warn the user before a service restart.
- Python-based Excel import tests require `MYSCHOOLS_PYTHON` to point to an existing Python 3 executable. Application server: Node.js 24 or newer. Run the full suite with `npm test`.
