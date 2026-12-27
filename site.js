"use strict";

const get = (id) => document.getElementById(id);
const pageSize = 12;
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));
const fmt = (n) => n.toLocaleString("en-US");
const status = (label) => label ? '<span class="label positive">Interaction</span>' : '<span class="label">No detectable effect</span>';
const drugLink = (id) => /^DB\d{5}$/.test(id)
  ? '<a href="https://go.drugbank.com/drugs/' + id + '" target="_blank" rel="noopener">' + id + '</a>'
  : esc(id || "—");
const state = { strain: 0, view: "predictions", feature: "drug", query: "", filter: "", page: 0 };
const data = window.atlasData;
const study = window.atlasStudy;
const featureLabels = {
  drug: "Drug features",
  protein: "Drug + protein features",
  rerun: "Full-library screen (drug features)",
};

function externalFeatures() {
  const external = study.strains[data.strains[state.strain].name].external;
  return ["drug", "protein"].filter((feature) => external[feature]?.rows.length);
}

function orderedStrains() {
  return data.strains.map((strain, index) => ({
    strain, index,
    externalCount: study.strains[strain.name].external.drug?.rows.length ||
      study.strains[strain.name].external.protein?.rows.length || 0,
  })).sort((a, b) => b.externalCount - a.externalCount || a.strain.name.localeCompare(b.strain.name));
}

function selectedExternalFeature(available = externalFeatures()) {
  return available.includes(state.feature) ? state.feature : available[0];
}

function selectedSource() {
  const strain = data.strains[state.strain];
  const archived = study.strains[strain.name];
  if (state.view === "internal") return strain.internal;
  if (state.view === "external") return archived.external[selectedExternalFeature()];
  return state.feature === "rerun" ? strain.predictions : archived.predictions[state.feature];
}

function compoundName(row) {
  return study.names[row[0]] || row[1];
}

function nameMarkup(name) {
  const [genus, species, ...suffix] = name.split(" ");
  return "<em>" + esc(genus + " " + species) + "</em>" + (suffix.length ? " <small>" + esc(suffix.join(" ")) + "</small>" : "");
}

function syncStrain(taxon) {
  const index = data.strains.findIndex(s => s.name.toLowerCase() === String(taxon || "").toLowerCase());
  if (index !== -1) state.strain = index;
  const activeTaxon = data.strains[state.strain].name;
  const modelSelect = get("model-strain");
  if (modelSelect && modelSelect.value !== activeTaxon) modelSelect.value = activeTaxon;
  const pills = get("strain-pills");
  if (pills) {
    pills.querySelectorAll("button").forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.strain === activeTaxon));
    });
  }
  const exploreLink = get("model-explore-link");
  if (exploreLink) {
    exploreLink.href = "#evidence?" + new URLSearchParams({ taxon: activeTaxon });
  }
  const z = study.strains[activeTaxon];
  const candidates = new Set([...z.predictions.drug, ...z.predictions.protein].map(r => r[0])).size;
  const internalCount = data.strains[state.strain].internal?.rows?.length || 0;
  const external = new Set(externalFeatures().flatMap(k => z.external[k].rows.map(r => r[0]))).size;
  get("strain-summary").textContent = candidates + " candidate compounds · " + internalCount + " internal CV records" + (external ? " · " + external + " external validation pairs" : "");
  get("strain-name").innerHTML = nameMarkup(activeTaxon);
  get("app").hidden = false;
  setView(state.view);
}

function metrics(values) {
  return '<div class="metrics">' + values.map(([value, label]) =>
    "<div><strong>" + value + "</strong><span>" + label + "</span></div>").join("") + "</div>";
}

function candidatePlot(rows) {
  const top = [...rows].sort((a, b) => b[2] - a[2]).slice(0, 6);
  return '<figure class="chart-card rank-figure"><div class="figure-heading"><h3>Highest-scoring compounds</h3>' +
    '<span>Model score</span></div><ol class="score-chart">' +
    top.map((row) => {
      const name = compoundName(row) || row[0];
      return '<li><span class="bar-label" title="' + esc(name + " · " + row[0]) + '">' + esc(name) +
        '</span><span class="bar-track" aria-hidden="true"><span style="--score:' + (row[2] * 100).toFixed(3) +
        '%"></span></span><span class="score-value">' + row[2].toFixed(3) + '</span></li>';
    }).join("") + '</ol><div class="score-axis" aria-hidden="true"><div><span>0</span><span>0.25</span><span>0.50</span><span>0.75</span><span>1.00</span></div></div></figure>';
}

function discriminationPlot(set, kind) {
  const positives = set.rows.filter((row) => row[4] === 1).length;
  const negatives = set.rows.length - positives;
  const pr = kind === "pr";
  const x = (v) => (53 + 301 * v).toFixed(2);
  const y = (v) => (197 - 179 * v).toFixed(2);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const sorted = [...set.rows].sort((a, b) => b[2] - a[2]);
  let tp = 0, fp = 0;
  const points = ["M" + x(0) + "," + y(pr ? 1 : 0)];
  sorted.forEach((row, index) => {
    if (row[4]) tp++; else fp++;
    if (sorted[index + 1]?.[2] === row[2]) return;
    points.push(pr ? "V" + y(tp / (tp + fp)) + "H" + x(tp / positives)
      : "L" + x(fp / negatives) + "," + y(tp / positives));
  });
  const xLabel = pr ? "Recall" : "False positive rate";
  const yLabel = pr ? "Precision" : "True positive rate";
  const baseline = pr
    ? "M" + x(0) + "," + y(positives / set.rows.length) + "H" + x(1)
    : "M" + x(0) + "," + y(0) + "L" + x(1) + "," + y(1);
  const grid = ticks.map((value) =>
    '<path class="grid-line" d="M53 ' + y(value) + 'H354 M' + x(value) + ' 18V197"/>' +
    '<path class="axis-line" d="M49 ' + y(value) + 'H53 M' + x(value) + ' 197V201"/>' +
    '<text x="45" y="' + (Number(y(value)) + 3.8) + '" text-anchor="end">' + value + '</text>' +
    '<text x="' + x(value) + '" y="215" text-anchor="middle">' + value + '</text>').join("");
  return '<svg class="graph" viewBox="0 0 374 241" role="img" aria-label="' + (pr ? "Precision-recall curve" : "ROC curve") +
    ' from the selected validation scores">' + grid + '<path class="baseline" d="' + baseline +
    '"/><path class="axis-line" d="M53 18V197H354"/><path class="curve" d="' + points.join("") +
    '"/><text class="axis-label" x="203.5" y="233" text-anchor="middle">' + xLabel +
    '</text><text class="axis-label" transform="translate(13 107.5) rotate(-90)" text-anchor="middle">' + yLabel + '</text></svg>';
}

function matrixTable(counts) {
  const cell = (value, total) => {
    const share = total ? value / total : 0;
    return '<td style="--shade:' + (share * 80 + 8).toFixed(2) + '%"' +
      (share >= .85 ? ' class="dark-cell"' : '') + '><b>' + value +
      '</b><span>' + (total ? (100 * share).toFixed(1) + "%" : "n/a") + '</span></td>';
  };
  return '<table class="matrix" aria-label="Confusion matrix with counts and percentages within observed classes">' +
    '<thead><tr><th scope="col">Observed</th><th scope="col">Pred. no effect</th><th scope="col">Pred. interaction</th></tr></thead><tbody>' +
    '<tr><th scope="row">No effect</th>' + cell(counts[0], counts[0] + counts[1]) + cell(counts[1], counts[0] + counts[1]) + '</tr>' +
    '<tr><th scope="row">Interaction</th>' + cell(counts[2], counts[2] + counts[3]) + cell(counts[3], counts[2] + counts[3]) + '</tr></tbody></table>';
}

function validationChart(set) {
  const counts = [0, 0, 0, 0];
  set.rows.forEach((row) => counts[row[4] * 2 + row[3]]++);
  const curvePanel = set.roc == null ? "" : '<figure class="chart-card plot-panel"><div class="figure-heading"><h3>Performance curves</h3>' +
    '<div class="plot-switch" role="group" aria-label="Curve type"><button type="button" data-curve="roc" aria-pressed="true">ROC</button>' +
    '<button type="button" data-curve="pr" aria-pressed="false">Precision–recall</button></div></div>' +
    '<div id="curve-content">' + discriminationPlot(set, "roc") + '</div></figure>';
  return '<div class="validation-grid' + (curvePanel ? "" : " matrix-only") + '">' + curvePanel +
    '<figure class="chart-card matrix-panel"><div class="figure-heading"><h3>Confusion matrix</h3></div>' +
    '<div class="matrix-fill">' + matrixTable(counts) + '</div></figure></div>';
}

function setView(name) {
  const available = externalFeatures();
  if (name === "external" && !available.length) name = "predictions";
  const feature = name === "external" ? selectedExternalFeature(available) : state.feature;
  if (name === "external" && state.feature !== "rerun") state.feature = feature;
  state.view = name;
  state.query = "";
  state.filter = "";
  state.page = 0;
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.hidden = button.dataset.view === "external" && !available.length;
    button.setAttribute("aria-pressed", button.dataset.view === name);
  });
  const isPrediction = name === "predictions";
  const isRerun = isPrediction && state.feature === "rerun";
  const picker = get("feature");
  picker.replaceChildren(...(name === "external" ? available : ["drug", "protein", ...(isPrediction ? ["rerun"] : [])])
    .map((key) => new Option(featureLabels[key], key)));
  picker.value = feature;
  get("feature-control").hidden = name === "internal";
  get("fixed-feature").hidden = name !== "internal";
  const source = selectedSource();
  if (!source || isPrediction && !source.length) {
    get("content").innerHTML = '<p class="empty">No records</p>';
    return;
  }
  const number = (v) => v == null ? "—" : v.toFixed(3);
  const top = isPrediction
    ? '<div class="prediction-summary"><strong>' + fmt(source.length) + '</strong> ' +
      (isRerun ? "compounds scored" : "candidate compounds") + '</div>' + candidatePlot(source)
    : metrics([[source.rows.length, "Validation records"], [number(source.roc), "ROC-AUC"], [number(source.ap), "Average precision"]]) + validationChart(source);

  get("content").innerHTML = top +
    '<div class="tools"><input type="search" id="drug-search" aria-label="Search compounds" placeholder="Drug name or DrugBank ID" autocomplete="off">' +
    '<select id="record-filter" aria-label="Filter records"><option value="">All records</option>' +
    (isPrediction ? (isRerun ? '<option value="positive">Predicted interactions only</option>' : "") +
      '<option value="high">Score &gt; 0.80</option>'
      : '<option value="error">Prediction errors only</option><option value="positive">Predicted interactions only</option>') +
    '</select><button type="button" id="export">Export CSV</button></div><div id="records"></div>';
  get("drug-search").addEventListener("input", (event) => {
    state.query = event.target.value.trim().toLowerCase(); state.page = 0; showRecords();
  });
  get("record-filter").addEventListener("change", (event) => {
    state.filter = event.target.value; state.page = 0; showRecords();
  });
  get("export").addEventListener("click", saveRecords);
  if (!isPrediction) {
    const curveButtons = get("content").querySelectorAll("[data-curve]");
    curveButtons.forEach((button) => button.addEventListener("click", () => {
      curveButtons.forEach((b) => b.setAttribute("aria-pressed", b === button));
      get("curve-content").innerHTML = discriminationPlot(source, button.dataset.curve);
    }));
  }
  showRecords();
}

function filteredRows() {
  const source = selectedSource();
  const rows = state.view === "predictions" ? source : source.rows;
  return rows.filter((row) => (row[0].toLowerCase().includes(state.query) || (compoundName(row) || "").toLowerCase().includes(state.query))
    && (state.filter !== "positive" || row[3] === 1)
    && (state.filter !== "high" || row[2] > .8)
    && (state.filter !== "error" || row[3] !== row[4])).sort((a, b) => b[2] - a[2]);
}

function showRecords() {
  const rows = filteredRows();
  const isValidation = state.view !== "predictions";
  const start = state.page * pageSize;
  get("export").disabled = rows.length === 0;
  if (!rows.length) {
    get("records").innerHTML = '<p class="empty" role="status">No matching records. Try a different search or filter.</p>';
    return;
  }
  const body = rows.slice(start, start + pageSize).map((r) =>
    '<tr><td class="id">' + drugLink(r[0]) + "</td><td>" + (compoundName(r) ? esc(compoundName(r)) : '<span class="label">Name unavailable</span>') +
    '</td><td class="number">' + r[2].toFixed(3) + "</td><td>" + status(r[3]) + "</td>" +
    (isValidation ? "<td>" + status(r[4]) + "</td>" : "") + '<td><a class="pair-link" href="#evidence?' +
    new URLSearchParams({drug: r[0] || compoundName(r), taxon: data.strains[state.strain].name}) +
    '" aria-label="Explore evidence for ' + esc(compoundName(r) || r[0]) + '">Explore pair &#8594;</a></td></tr>').join("");
  get("records").innerHTML =
    '<div class="table-wrap"><table class="records"><thead><tr><th scope="col">DrugBank ID</th><th scope="col">Drug name</th>' +
    '<th scope="col" aria-sort="descending">Model score ↓</th><th scope="col">Prediction</th>' + (isValidation ? '<th scope="col">Observed label</th>' : "") +
    '<th scope="col">Explorer</th></tr></thead><tbody>' + body + '</tbody></table></div><div class="pager"><span role="status">Showing ' +
    fmt(start + 1) + "–" + fmt(Math.min(start + pageSize, rows.length)) + " / " + fmt(rows.length) +
    ' records</span><div><button type="button" id="prev"' + (start ? "" : " disabled") + '>Previous</button><button type="button" id="next"' +
    (start + pageSize < rows.length ? "" : " disabled") + ">Next</button></div></div>";
  for (const [id, delta] of [["prev", -1], ["next", 1]]) {
    get(id).addEventListener("click", () => {
      state.page += delta; showRecords(); get(id).focus();
    });
  }
}

function saveRecords() {
  const isValidation = state.view !== "predictions";
  const csvEscape = (v) => {
    const s = String(v);
    return '"' + (/^[=+@-]/.test(s) ? "'" : "") + s.replace(/"/g, '""') + '"';
  };
  const strain = data.strains[state.strain].name;
  const source = state.view === "internal" ? "internal_validation" : state.view === "external" ? "external_validation"
    : state.feature === "rerun" ? "full_screen_rerun" : "candidate_screen";
  const selectedFeature = state.view === "external" ? selectedExternalFeature() : state.feature;
  const feature = state.view !== "internal" && selectedFeature === "protein" ? "drug_plus_protein" : "drug";
  const header = "drugbank_id,drug_name,model_score,predicted_label" + (isValidation ? ",observed_label" : "") + ",strain,source,features";
  const rows = filteredRows().map((row) => [row[0], compoundName(row), ...row.slice(2), strain, source, feature].map(csvEscape).join(","));
  const url = URL.createObjectURL(new Blob([header + "\r\n" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = strain.replace(/ /g, "_") + "_" + source + "_" + feature + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const rankedStrains = orderedStrains();
const taxonSelect = get("pair-taxon");
const modelStrainSelect = get("model-strain");
if (modelStrainSelect) {
  modelStrainSelect.append(...rankedStrains.map(x => new Option(x.strain.name + (x.externalCount ? " (" + x.externalCount + " ext.)" : ""), x.strain.name)));
  modelStrainSelect.addEventListener("change", (event) => {
    syncStrain(event.target.value);
  });
}
const strainPills = get("strain-pills");
if (strainPills) {
  strainPills.innerHTML = rankedStrains.map(x =>
    '<button type="button" class="strain-pill" data-strain="' + esc(x.strain.name) + '" aria-pressed="false">' +
    nameMarkup(x.strain.name) + (x.externalCount ? ' <span class="pill-count">' + x.externalCount + ' ext.</span>' : '') +
    '</button>'
  ).join("");
  strainPills.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-strain]");
    if (btn) syncStrain(btn.dataset.strain);
  });
}
const overviewStrainGrid = get("overview-strain-grid");
if (overviewStrainGrid) {
  overviewStrainGrid.innerHTML = rankedStrains.map(x => {
    const name = x.strain.name;
    const z = study.strains[name];
    const candidates = new Set([...z.predictions.drug, ...z.predictions.protein].map(r => r[0])).size;
    const intRoc = x.strain.internal?.roc != null ? x.strain.internal.roc.toFixed(3) : "—";
    const extRocVal = z.external.drug?.roc ?? z.external.protein?.roc;
    const extBadge = x.externalCount
      ? '<span class="strain-badge validated">' + x.externalCount + ' external pairs' + (extRocVal != null ? ' · AUC ' + extRocVal.toFixed(2) : '') + '</span>'
      : '<span class="strain-badge">Internal CV</span>';
    return '<article class="strain-card"><div class="strain-card-top"><h3 class="strain-card-title">' + nameMarkup(name) + '</h3>' + extBadge + '</div>' +
      '<p class="strain-card-stats"><span><strong>' + fmt(candidates) + '</strong> candidates</span><span>·</span><span>Internal ROC-AUC <strong>' + intRoc + '</strong></span></p>' +
      '<div class="strain-card-links"><a href="#models?' + new URLSearchParams({ strain: name }) + '">Model benchmark →</a>' +
      '<a href="#evidence?' + new URLSearchParams({ taxon: name }) + '">Explore pairs →</a></div></article>';
  }).join("");
}
for (const [title, list] of [
  ["With external validation", rankedStrains.filter(x => x.externalCount).map(x => x.strain.name)],
  ["Other study strains", rankedStrains.filter(x => !x.externalCount).map(x => x.strain.name)],
  ["Additional database taxa", window.pairDossier.strains.filter(s => !study.strains[s])]
]) {
  if (!list.length) continue;
  const group = document.createElement("optgroup");
  group.label = title;
  group.append(...list.map(name => new Option(name,name)));
  taxonSelect.append(group);
}
get("strain-total").textContent = rankedStrains.length;
get("external-total").textContent = rankedStrains.reduce((n,x)=>n+x.externalCount,0);
get("assay-total").textContent = new Set(window.evidenceRegister.filter(r=>r.kind==="Atlas assay").map(r=>r.drug+"|"+r.taxon)).size;
get("feature").addEventListener("change", (event) => {
  state.feature = event.target.value;
  setView(state.view);
});
document.querySelectorAll("[data-view]").forEach((button) =>
  button.addEventListener("click", () => setView(button.dataset.view)));
syncStrain(rankedStrains[0].strain.name);

const pages = [...document.querySelectorAll("[data-page]")];
const pageTitles = {
  project: "ASD Drug–Microbiome Atlas",
  evidence: "Drug–Microbe Explorer | ASD Drug–Microbiome Atlas",
  models: "Strain Models | ASD Drug–Microbiome Atlas",
  literature: "Literature & Cohorts | ASD Drug–Microbiome Atlas",
};
function route() {
  const [rawHash, rawQuery] = location.hash.split("?");
  if (rawHash === "#main") return;
  if (rawHash === "#model" || (rawHash === "#evidence" && new URLSearchParams(rawQuery).get("browse") === "1")) {
    const params = new URLSearchParams(rawQuery);
    params.delete("browse");
    if (!params.has("strain") && params.has("taxon")) {
      params.set("strain", params.get("taxon"));
      params.delete("taxon");
    }
    const qs = params.toString();
    history.replaceState(null, "", "#models" + (qs ? "?" + qs : ""));
  }
  if (rawHash === "#overview" && !location.hash.includes("?")) history.replaceState(null, "", "#project");
  const [activeHash, activeQuery] = location.hash.split("?");
  const section = pages.find((page) => "#" + page.id === activeHash) || pages[0];
  if (section.id === "models") {
    const params = new URLSearchParams(activeQuery);
    const reqStrain = params.get("strain") || params.get("taxon");
    const reqView = params.get("view");
    if (reqView && ["predictions", "internal", "external"].includes(reqView)) {
      state.view = reqView;
    }
    syncStrain(reqStrain || data.strains[state.strain].name);
  }
  document.title = pageTitles[section.id] || pageTitles.project;
  window.scrollTo(0, 0);
  for (const page of pages) page.hidden = page !== section;
  for (const link of document.querySelectorAll("[data-route]")) {
    if (link.dataset.route === section.id) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", route);
route();

const literature = window.atlasLiterature;
const asdPapers = window.researchAtlas.sources.filter((source) => source.title);
const allPapers = [...(literature?.records || []).map((paper) => [...paper, "drug"]),
  ...asdPapers.map((p) => [p.id, p.year, p.by, p.journal, p.type, p.title, p.topic])];
const evidenceTypes = {
  growth: "Single-strain growth", community: "Community response", mechanism: "Mechanism",
  human: "Human study", modelling: "Modelling",
};
const normalize = (value) => value.toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "")
  .replace(/ß/g, "ss").replace(/[–—]/g, "-");
const classifyPaper = window.atlasPairReport.classifyPaper;
const asdTerm = '("Autism Spectrum Disorder"[Mesh] OR autism[tiab] OR ASD[tiab])';
const microbeTerm = '("Gastrointestinal Microbiome"[Mesh] OR "gut microbiome"[tiab] OR "gut microbiota"[tiab] OR bacteria[tiab])';
const pubmedSearch = (query) => "https://pubmed.ncbi.nlm.nih.gov/?term=" + encodeURIComponent(query);

function showPapers() {
  if (!literature?.records) {
    get("paper-count").textContent = "Catalogue unavailable";
    return;
  }
  const search = normalize(get("paper-search").value.trim()).split(/\s+/);
  const type = get("paper-type").value;
  const topic = get("paper-topic").value;
  const drug = get("paper-drug").value.trim();
  const taxon = get("paper-taxon").value.trim();
  const asdOnly = get("paper-asd").checked;
  get("reset-papers").hidden = !(drug || taxon || topic || type || asdOnly || search.some(Boolean));
  const field = (value) => '"' + value.replace(/["\[\]\\]/g, " ") + '"[tiab]';
  get("combined-query").href = pubmedSearch([drug ? field(drug) : '(medication[tiab] OR drug[tiab] OR pharmacological[tiab])',
    microbeTerm, taxon ? field(taxon) : "", asdOnly ? asdTerm : ""].filter(Boolean).join(" AND "));
  const direction = get("paper-sort").value === "oldest" ? 1 : -1;
  const eligible = allPapers.filter((record) => (!type || record[4] === type) && (!topic || record[6] === topic) &&
    search.every((word) => normalize(record.join(" ") + " " + evidenceTypes[record[4]]).includes(word)));
  const ranked = eligible.map((record) => {
    const scope = classifyPaper(record, drug, taxon, asdOnly);
    if (scope !== null) return {record, scope, partial: false};
    if (drug && taxon) {
      if (classifyPaper(record, drug, "", asdOnly) !== null) return {record, scope: "Partial match: medication only", partial: true};
      if (classifyPaper(record, "", taxon, asdOnly) !== null) return {record, scope: "Partial match: taxon only", partial: true};
    }
    return null;
  }).filter(Boolean).sort((a, b) => Number(a.partial) - Number(b.partial) || direction * (a.record[1] - b.record[1] || a.record[0] - b.record[0]));
  const combined = ranked.filter((record) => !record.partial).length;
  const partial = ranked.length - combined;
  get("paper-count").textContent = drug && taxon ? `${combined} combined matches · ${partial} partial matches` :
    ranked.length + (ranked.length === 1 ? " publication" : " publications");
  get("topic-buttons").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.topic === topic)));
  get("type-bars").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === type)));
  get("papers").innerHTML = ranked.map(({record: [pmid, year, authors, journal, kind, title], scope, partial}) => {
    const metric = literature.journalMetrics?.[journal];
    return '<li><article><time datetime="' + year + '">' + year + '</time><div class="paper-main">' +
      '<h2><a href="https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/" target="_blank" rel="noopener">' +
      esc(title) + '</a></h2><p class="paper-byline">' + esc(authors) + ' <span aria-hidden="true">·</span> ' +
      '<cite>' + esc(journal) + '</cite> <span aria-hidden="true">·</span> PMID ' + pmid +
      '</p>' + (scope ? '<p class="paper-scope' + (partial ? ' partial' : '') + '">' + esc(scope) + '</p>' : '') +
      '</div><div class="paper-side"><span class="evidence-tag tag-' + kind + '">' + evidenceTypes[kind] + '</span>' +
      (metric ? '<a class="paper-jif" href="' + esc(metric[2]) + '" target="_blank" rel="noopener" title="' +
        esc(journal + " Journal Impact Factor (" + metric[0] + ")") +
        '">' + metric[0] + ' JIF <b>' + metric[1].toFixed(1) + '</b></a>' : "") +
      '</div></article></li>';
  }).join("") || '<li class="empty">No matching publications</li>';
}
get("paper-search").addEventListener("input", showPapers);
get("paper-type").addEventListener("change", showPapers);
get("paper-sort").addEventListener("change", showPapers);
get("paper-topic").addEventListener("change", showPapers);
get("paper-asd").addEventListener("change", showPapers);
get("paper-drug").addEventListener("input", showPapers);
get("paper-taxon").addEventListener("input", showPapers);
const asdCount = allPapers.filter((paper) => paper[6] === "asd").length;
const jointCount = allPapers.filter((paper) => paper[6] === "joint").length;
get("topic-total").textContent = allPapers.length;
get("topic-ring").style.setProperty("--share", (100 * (jointCount + asdCount) / Math.max(1, allPapers.length)) + "%");
get("topic-ring").style.setProperty("--joint-share", (100 * jointCount / Math.max(1, allPapers.length)) + "%");
get("topic-buttons").innerHTML = [["", "All publications", allPapers.length], ["joint", "ASD + medication + microbiome", jointCount], ["asd", "ASD & microbiome", asdCount],
  ["drug", "Drug–microbe interactions", allPapers.length - asdCount - jointCount]].map(([value, label, count]) =>
    '<button type="button" data-topic="' + value + '"><span>' + esc(label) + '</span><b>' + count + '</b></button>').join("");
const byType = Object.entries(evidenceTypes).map(([key, label]) => [key, label, allPapers.filter((p) => p[4] === key).length]);
const maxType = Math.max(1, ...byType.map((x) => x[2]));
get("type-bars").innerHTML = byType.map(([key, label, count]) => '<button type="button" data-type="' + key + '">' +
  '<span>' + esc(label) + '</span><span class="type-track" aria-hidden="true"><i style="--share:' +
  (100 * count / maxType) + '%"></i></span><b>' + count + '</b></button>').join("");
get("topic-buttons").addEventListener("click", (e) => {
  const button = e.target.closest("[data-topic]");
  if (button) { get("paper-topic").value = button.dataset.topic; showPapers(); }
});
get("type-bars").addEventListener("click", (e) => {
  const button = e.target.closest("[data-type]");
  if (button) { const select = get("paper-type"); select.value = select.value === button.dataset.type ? "" : button.dataset.type; showPapers(); }
});
function resetPapers() {
  for (const f of ["paper-topic","paper-type","paper-drug","paper-taxon","paper-search"]) get(f).value = "";
  get("paper-asd").checked = false;
  get("paper-sort").value = "recent";
}
get("reset-papers").addEventListener("click", () => { resetPapers(); showPapers(); });
function literatureRoute() {
  if (!location.hash.startsWith("#literature?")) return;
  const params = new URLSearchParams(location.hash.split("?")[1]);
  resetPapers();
  get("paper-drug").value = params.get("drug") || "";
  get("paper-taxon").value = params.get("taxon") || "";
  get("paper-asd").checked = params.get("topic")==="asd";
  showPapers();
}
window.addEventListener("hashchange",literatureRoute);
literatureRoute();
showPapers();
get("asd-query").href = "https://pubmed.ncbi.nlm.nih.gov/?term=" + encodeURIComponent(
  '("Autism Spectrum Disorder"[Mesh] OR autism[tiab]) AND ("Gastrointestinal Microbiome"[Mesh] OR "gut microbiome"[tiab] OR "gut microbiota"[tiab])');
if (study?.strategy?.length === 4) {
  const join = (terms) => terms.map((term) => "(" + term + ")").join(" AND ");
  const original = join(study.strategy);
  const url = "https://pubmed.ncbi.nlm.nih.gov/?term=";
  get("original-query").href = url + encodeURIComponent(original);
  const update = join([...study.strategy.slice(0, 3), '"2026/04/01"[PDAT] : "3000/12/31"[PDAT]']);
  get("update-query").href = url + encodeURIComponent(update);
}
const pubmedMenu = get("pubmed-menu");
document.addEventListener("click", (event) => {
  if (!pubmedMenu.contains(event.target) || event.target.closest("a")) pubmedMenu.open = false;
});
pubmedMenu.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && pubmedMenu.open) {
    pubmedMenu.open = false;
    pubmedMenu.querySelector("summary").focus();
  }
});
