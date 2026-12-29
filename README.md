# ASD Drug–Microbiome Atlas

Interactive research companion for exploring drug–microbe interactions across gut bacterial strains associated with autism spectrum disorder (ASD): **[https://asd-drug-microbe-atlas.vercel.app/](https://asd-drug-microbe-atlas.vercel.app/)**

## Overview of the Web Portal

The portal is a self-contained static web application organized into four main sections:

1. **Overview (`#project`)**: Study summary metrics (`24` ASD microbiome studies, `13` modeled bacterial strains, `6,102` screened compounds, `12` growth assay pairs), featured interaction examples, the study workflow figure, and a summary grid of all **13 Modeled ASD Strains**.
2. **Drug–Microbe Explorer (`#evidence`)**: Query drug–bacterium pairs by species/strain and drug name or DrugBank accession (`DBxxxxx`). Integrates *in vitro* growth curves (`OD578`), ensemble model predictions and validation records, external database records (MASI 2.0, MDIPID), ASD clinical cohort observations, shareable deep links, and client-side A4 PDF dossier export.
3. **Strain Models (`#models`)**: Browse per-strain ensemble machine-learning predictions and validation benchmarks across all 13 ASD-associated strains using drug descriptors, drug + microbial protein features, or the full-library DrugBank screen. Includes interactive ROC and Precision–Recall curves, confusion matrices, compound search/filtering, and CSV export.
4. **Literature & Cohorts (`#literature`)**: Filter and search 31 curated publications alongside human and community ASD cohort findings, with a combined PubMed query builder.

## Running Locally

Because the site is 100% static HTML/CSS/JavaScript with prebuilt dataset bundles, no build step or API key is required:

```bash
python3 -m http.server 8781 --bind 127.0.0.1
```

Then open [http://127.0.0.1:8781/](http://127.0.0.1:8781/) in any modern browser.

## Deploying on Vercel

This repository is pre-configured for zero-configuration static hosting on [Vercel](https://vercel.com/):

1. Import **`mmetalab/asd-drug-microbe-atlas`** in Vercel.
2. Keep the default settings (**Framework Preset**: `Other`, **Root Directory**: `./`, **Build Command**: *empty*, **Output Directory**: *empty*).
3. Click **Deploy**. `vercel.json` automatically configures security headers and cache headers for static data and media assets.

## License & Notice

- Client-side PDF generation uses vendored `pdf-lib` v1.17.1 (MIT License; see [`pdf-lib-LICENSE.txt`](./pdf-lib-LICENSE.txt)).
- For research use only. Model scores and *in vitro* measurements do not establish clinical outcomes in individuals with ASD.
