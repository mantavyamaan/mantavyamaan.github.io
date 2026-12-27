# Mantavya Maan — Portfolio

Source for my portfolio website: **[mantavyamaan.github.io](https://mantavyamaan.github.io/)**

4th year B.S. Mathematics undergraduate at IIT Bombay, building LLM routing, RAG and multi-agent systems grounded in probability and optimization.

## What's here

| File | Purpose |
| --- | --- |
| `index.html` | The page, with no build step |
| `style.css` | All of the styling |
| `router.js` | The live router demo: the same scoring and simulation as Neural Gateway, drawn as a metal terrain in plain WebGL2 |
| `flow.js` | One clock for the page, the 3D scene and the panels, so that they move together as you scroll |
| `motion.js` | How titles and panels arrive at any scroll speed, the two-second opening, light on the glass edges, the stack of jobs and the small 3D figures in Skills |
| `field.js` | The 3D scene behind the page: a portrait lit by the mouse, metal surfaces and a landscape in plain WebGL2, no libraries |
| `forms.js` | The math that builds each 3D shape, run off the main thread so that it never holds up a scroll |
| `me-depth.webp` | Height map and cut-out for the portrait in the scene |
| `assets/scene/` | Still pictures shown where WebGL2 isn't available |
| `assets/projects/` | Screenshots of the four scoring consoles and the other projects |
| `me.webp`, `me.jpg` | Portrait in the hero, and the copy search engines read |
| `og-image.jpg` | 1200×630 preview card used when the link is shared |
| `mantavya_resume.pdf` | Resume linked from the site |
| `sitemap.xml`, `robots.txt` | Search engine hints |

On phones and tablets the same scene runs in a lighter form: the shapes hold still while the page slides over them, it draws at 30 frames a second, and it rests while the router is on screen. The lamp on the portrait swings slowly there, and comes to your finger when you tap.

The router on the page is a small port of [Neural Gateway](https://github.com/mantavyamaan/Neural-Gateway)'s scoring step, running on made-up models.
