"use strict";

(() => {
  const state = (value) => ({ retrieved: "Available", unavailable: "Unavailable", no_match: "No match",
    ambiguous: "Ambiguous match", not_queried: "Not queried", link_only: "Link only" }[value] || value || "Not available");
  const limited = (rows, n = 8) => rows.slice(0, n);

  function tables(pair) {
    const d = pair.databases;
    const data = [];

    if (d) {
      data.push({ title: "Compound identity", headers: ["Property", "PubChem", "ChEMBL"], widths: [.28, .36, .36], rows: [
        ["Record", d.pubchem?.id || state(d.pubchem?.status), d.chembl?.id || state(d.chembl?.status)],
        ["Molecular formula", d.pubchem?.formula || "Not retrieved", d.chembl?.formula || "Not retrieved"],
        ["Molecular weight (g/mol)", d.pubchem?.weight || "Not retrieved", d.chembl?.weight || "Not retrieved"],
        ["InChIKey", d.pubchem?.inchiKey || "Not retrieved", d.chembl?.inchiKey || "Not retrieved"],
        ["Match scope", d.pubchem?.status === "retrieved" ? "Name-resolved compound" : "No verified match",
          d.chembl?.status === "retrieved" ? "Exact preferred-name match" : "No verified match"],
      ]});

      data.push({ title: "Database coverage", headers: ["Resource", "Status", "Evidence scope"], widths: [.24, .17, .59], rows: [
        ["ENA Taxonomy", state(d.taxonomy?.status), d.taxonomy?.lineage ? "Species identity and taxonomic lineage; not a strain-level phylogeny" : "No taxonomic record retrieved"],
        ["PubChem", state(d.pubchem?.status), "Compound identity; not interaction validation"],
        ["ChEMBL", state(d.chembl?.status), "Compound properties, if retrieved"],
        ["ChEMBL bioactivity", state(d.activities?.status), d.activities?.status === "retrieved" ? `${d.activities.total} species-filtered assay records; not a verified strain match` : "Species-filtered assay evidence not retrieved or not matched"],
        ["MASI 2.0 (local index)", state(d.masi?.status), d.masi?.status === "retrieved" ? `${d.masi.total} literature-curated associations; not strain-level growth` : "No curated association record for this compound"],
        ["KEGG", state(d.kegg?.status), d.kegg?.status === "retrieved" ? `${d.kegg.total} compound-name matches; pathway links need a resolved ID` : "Compound-name lookup unavailable"],
        ["BacDive", state(d.bacdive?.status), d.bacdive?.status === "retrieved" ? `${d.bacdive.count} strain records for this taxon; phenotypes require per-strain records` : "Strain index unavailable"],
        ["ClinicalTrials.gov", state(d.trials?.status), d.trials?.status === "retrieved" ? `${d.trials.total} registered trials for the compound; registration is not efficacy` : "Trial registry search unavailable"],
        ["Europe PMC", state(d.literature?.status), d.literature?.status === "retrieved" ? `${d.literature.records?.length || 0} abstracts retrieved from ${d.literature.total} search hits` : "Live abstract retrieval unavailable"],
        ["DrugBank", "Link only", "Identifier link; database content not imported"],
      ]});

      if (d.activities?.records?.length) data.push({ title: "Bioactivity records",
        headers: ["Assay", "Organism", "Endpoint", "Value"], widths: [.24, .32, .20, .24],
        rows: limited(d.activities.records).map(r => [r.assay, r.organism, r.type, [r.value, r.units].filter(Boolean).join(" ")]) });

      if (d.masi?.status === "retrieved" && d.masi.records?.length) {
        const interesting = d.masi.records.filter(r => /alter|abundance/i.test(r.category || ""));
        const chosen = (interesting.length ? interesting : d.masi.records).slice(0, 8);
        data.push({ title: "MASI curated associations", headers: ["Microbe", "Change / effect", "Evidence (PMID)"], widths: [.32, .42, .26],
          rows: chosen.map(r => [r.microbe || "Not specified",
            [r.change, r.mechanism, r.outcome].filter(Boolean).join(" — ").slice(0, 160) || r.category || "Association recorded",
            r.pmid ? `PMID ${r.pmid}` : "Source record"]) });
      }

      if (d.kegg?.status === "retrieved" && d.kegg.records?.length) data.push({ title: "KEGG compound matches",
        headers: ["ID", "Names"], widths: [.18, .82], rows: limited(d.kegg.records).map(r => [r.id, r.names]) });

      if (d.trials?.status === "retrieved" && d.trials.records?.length) data.push({ title: "Clinical trial registry",
        headers: ["NCT ID", "Title / status"], widths: [.18, .82],
        rows: limited(d.trials.records).map(r => [r.id || "NCT", `${r.title || "Untitled"} (${state(r.status)})`]) });

      if (d.bacdive?.status === "retrieved" && d.bacdive.strainIds?.length) data.push({ title: "BacDive strain index",
        headers: ["Taxon", "Strain records"], widths: [.4, .6],
        rows: [[pair.strain.split(" ").slice(0, 2).join(" "), `${d.bacdive.count} records; example IDs ${d.bacdive.strainIds.slice(0, 5).join(", ")}`]] });
    }

    data.push({ title: "Evidence assessment", headers: ["Evidence layer", "Available evidence", "Interpretation"], widths: [.24, .34, .42], rows: [
      ["L1 Compound identity", d?.pubchem?.id || d?.chembl?.id ? "Cross-database identity records" : "No verified identity record", "Identity records do not validate an interaction"],
      ["L1 Microbial identity", d?.taxonomy?.taxId ? "Species-level taxonomy record" : "No taxonomy record", "Lineage is taxonomic hierarchy, not a phylogeny"],
      ["L2 Direct interaction", d?.activities?.status === "retrieved" || d?.masi?.status === "retrieved" ? "Assay or curated association records" : "No matched external interaction record", "Absence of a record is not evidence of no interaction"],
      ["L3 Mechanism context", d?.kegg?.status === "retrieved" || d?.bacdive?.status === "retrieved" ? "Pathway and strain-context records" : "No mechanism context retrieved", "Pathway matches do not establish a measured mechanism"],
      ["L4 Clinical context", d?.trials?.status === "retrieved" || d?.literature?.status === "retrieved" ? "Trial registry and literature records" : "No clinical context retrieved", "Registration and abstracts are not clinical efficacy"],
      ["Model prediction", pair.prediction.length ? `${pair.prediction.length} model variant(s)` : "No candidate prediction", "Predictive score; not a measured effect"],
      ["External validation", pair.external.length ? "Same drug–strain pair recorded" : "No exact-pair record", pair.external.length ? (pair.disagreement ? "At least one model label differs from observation" : "Model label(s) agree with observation") : "Absence of a record is not a negative result"],
      ["Project growth assay", pair.experimental ? `Growth AUC / control: ${pair.experimental.growthRatio.toFixed(2)}` : "Not included for this pair", pair.experimental ? "Direct in vitro observation under project conditions" : "No project assay is shown for this selection"],
      ["Project RNA sequencing", pair.experimental?.transcriptome ? "Bacterial transcriptional response measured" : "Not included for this pair", "Transcriptional response is not metabolite output or a patient outcome"],
    ]});

    data.push({ title: "Literature evidence", headers: ["Study", "Year", "Evidence scope"], widths: [.39, .10, .51],
      rows: pair.literature.map(p => [
        `${p.by?.includes(",") ? p.by.split(",")[0] + ", et al." : p.by || "Indexed study"} (PMID ${p.id})`,
        String(p.year || "Not available"), p.grade || "Abstract-level retrieval; relevance requires assessment",
      ])});

    return data;
  }

  if (typeof module === "undefined") window.atlasEvidenceTables = { tables };
  else module.exports = { tables };
})();
