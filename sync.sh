#!/bin/bash
# copies the site into t/ with one extra line that loads the test hooks first
R=/home/claude/mantavyamaan.github.io; cd /tmp/lc/w; mkdir -p t
cp $R/{flow,router,motion,forms,field}.js $R/style.css $R/me.webp $R/me-depth.webp $R/me.jpg $R/mantavya_resume.pdf t/; cp -r $R/assets t/
sed 's|<meta charset="UTF-8">|<meta charset="UTF-8"><script src="../hook.js"></script>|' $R/index.html > t/index.html; grep -c hook.js t/index.html
