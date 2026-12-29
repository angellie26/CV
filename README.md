# My CV website

- `netlify/start-content.json`: the CV text the site starts with. After you go online, change things with **Edit this website** at the bottom of the site, not here.
- `public/`: how the website looks. Colours are on the first line of `public/style.css`.
- `netlify/`: saves your changes, checks your password and makes the Word file.

The password is not in these files. It is in Netlify under Environment variables, with the name `EDIT_PASSWORD` (at least 10 characters). To change it, change it there and then deploy again.
