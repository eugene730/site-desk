# Site Desk

A browser app for small contractors that covers the work of a remote estimator and project coordinator:

- **Plan takeoff:** upload a PDF or image plan and pick the PDF page. Set the scale from a drawing scale (1/4" = 1'-0", 1:100, …) or by clicking a known dimension. Then measure lengths, areas and counts, with zoom, pan, Shift for straight lines and undo.
- **Estimate:** quantities times your cost library, plus waste, overhead and profit. You get a printable or PDF quote with your company name, and a CSV export.
- **Scope reader:** paste plan notes or specs. It picks out thicknesses, rebar, spacing, psi and allowances, and flags "verify / TBD / by others" lines. One click turns each flag into an RFI.
- **Coordination:** RFIs, submittals, tasks and change orders, with overdue flags and drafted follow-up messages.
- **Weekly report:** written automatically from all of the above.

Plain HTML, CSS and JavaScript. No build step, no server and no database: projects stay in the user's browser (localStorage, with plan images in IndexedDB) and can be saved or opened as project files. The only outside script is pdf.js, loaded from cdnjs when a PDF is first opened.

## Run locally
Open `index.html` in a browser, or run `python3 -m http.server` in this folder and visit http://localhost:8000.

## Free hosting
Any static host works. Upload this folder as it is.

- **Netlify Drop (easiest, no Git):** go to https://app.netlify.com/drop and drag this folder onto the page.
- **Vercel:** install the CLI with `npm i -g vercel`, then run `vercel` in this folder and accept the defaults (Framework: Other, no build command). Or push the folder to a GitHub repo and import it at https://vercel.com/new. `vercel.json` is included.
- **Cloudflare Pages:** go to Workers & Pages, choose Create, then Pages, then Upload assets, and drop the folder.
- **GitHub Pages:** push to a repo, then in Settings, Pages, choose Deploy from branch, `main`, root.

## Files
- `index.html`: page shell and navigation
- `css/app.css`: styles, including the print layout for quotes and reports
- `js/app.js`: all logic (takeoff maths, estimate, scope reader, coordination, report, files)
- `vercel.json`: optional Vercel settings
