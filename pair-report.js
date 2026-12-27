"use strict";

(() => {
  const research = typeof module === "undefined" ? window.researchAtlas : require("./research-data.js");
  const featureNames = { drug: "Drug features", protein: "Drug + protein features", rerun: "Full-screen rerun (drug features)" };
  const sourceNames = { candidates: "Project prediction", external: "External validation", internal: "Internal validation", rerun: "Full-library screen" };
  const profile = "The atlas combines a meta-analysis of 24 autism spectrum disorder (ASD) case-control microbiome studies with an ensemble-learning analysis of 13 bacterial strains. Drug-only and drug-plus-protein models were evaluated against 102 external drug-strain pairs. The experimental follow-up included bacterial growth assays and transcriptomic profiling of Bacteroides xylanisolvens.";
  const growthRatios = {
    DB00578: { "Bacteroides xylanisolvens": 0.36, "Collinsella aerofaciens": 0.38, "Roseburia intestinalis": 0.34 },
    DB00354: { "Bacteroides xylanisolvens": 0.47, "Collinsella aerofaciens": 0.38, "Roseburia intestinalis": 0.67 },
  };
  const classByCompound = { risperidone: "antipsychotics" };
  const label = (flag) => flag === 1 ? "Interaction" : flag === 0 ? "No detectable effect" : "Not available";
  const normalize = (s) => research.normalize(s ?? "").replace(/[^a-z0-9\p{Script=Han}]+/gu, " ").trim();
  const includesTerm = (haystack, needle) => !!needle && (` ${normalize(haystack)} `).includes(` ${normalize(needle)} `);
  const termMatches = (a, b) => includesTerm(a, b) || includesTerm(b, a);

  function publishedEvidence(drug, strain) {
    const genus = strain.split(" ")[0];
    const group = classByCompound[normalize(drug)];
    return research.sources.flatMap((paper) => {
      const relation = paper.relations?.find((item) => includesTerm(strain, item.taxon) &&
        (item.level === "class" ? group === item.drug : normalize(drug) === item.drug));
      const sameDrug = includesTerm(paper.terms, drug);
      const sameTaxon = paper.topic === "asd" && (includesTerm(paper.terms, strain) || includesTerm(paper.terms, genus));
      const grade = relation ? `ASD cohort association at ${relation.level === "class" ? "drug-class" : "compound"} and ${relation.rank} levels` :
        sameDrug ? "Compound-specific evidence outside a matched ASD study" :
        sameTaxon ? "ASD taxon evidence without a matched drug exposure" :
        paper.id === 41952964 || paper.id === 34767757 ? "Background evidence from an ASD cohort" :
        paper.id === 29555994 ? "Background evidence from an in vitro drug screen" : null;
      const priority = relation ? 0 : sameDrug || sameTaxon ? 1 : 2;
      return grade ? [{ id: paper.id, title: paper.title || paper.referenceTitle, by: paper.by, journal: paper.journal, year: paper.year, summary: paper.summary, grade, relation, priority }] : [];
    }).sort((a, b) => a.priority - b.priority).slice(0, 5);
  }

  function getPairReport(atlas, study, strain, id, selection) {
    if (!/^DB\d{5}$/.test(id)) return null;
    const entry = atlas.strains.find((item) => item.name === strain);
    const archived = study.strains[strain];
    if (!entry || !archived) return null;
    const exact = (rows) => (rows || []).filter((r) => r[0] === id);
    const prediction = ["drug", "protein"].flatMap((feature) => exact(archived.predictions[feature])
      .map((r) => ({ feature, score: r[2], predicted: label(r[3]), source: "candidates" })));
    const rerun = exact(entry.predictions).map((r) => ({ feature: "rerun", score: r[2], predicted: label(r[3]), source: "rerun" }));
    const measurements = (rows, feature, source) => exact(rows).map((r) => ({
      feature, score: r[2], predicted: label(r[3]), observed: label(r[4]), agreement: r[3] === r[4], source,
    }));
    const external = ["drug", "protein"].flatMap((feature) => measurements(archived.external[feature]?.rows, feature, "external"));
    const internal = measurements(entry.internal?.rows, "drug", "internal");
    if (![...prediction, ...rerun, ...external, ...internal].length) return null;
    const name = study.names[id] || exact(archived.predictions.drug)[0]?.[1] || exact(archived.predictions.protein)[0]?.[1] ||
      exact(archived.external.drug?.rows)[0]?.[1] || exact(archived.external.protein?.rows)[0]?.[1] || id;
    // An archived model label is distinct from an observation and from a rerun label.
    const disagreement = external.some((r) => !r.agreement);
    const labelDifference = new Set(prediction.map((r) => r.predicted)).size > 1;
    const scores = new Map(prediction.map((r) => [r.feature, r.score]));
    const delta = scores.has("drug") && scores.has("protein") ? scores.get("protein") - scores.get("drug") : null;
    const literature = publishedEvidence(name, strain);
    const ratio = growthRatios[id]?.[strain];
    const experimental = ratio == null ? null : {
      growthRatio: ratio,
      response: "The project growth assay found a lower area under the growth curve than in the vehicle control.",
      transcriptome: strain === "Bacteroides xylanisolvens" ? "RNA sequencing identified a compound-specific bacterial transcriptional response. The study did not measure metabolite output for this pair." : null,
    };
    return { strain, id, name, selection, prediction, rerun, external, internal, delta, labelDifference, disagreement, literature, experimental };
  }

  function classifyPaper(record, drug, taxon, asdOnly) {
    const source = research.sources.find((item) => item.id === record[0]);
    const text = [record[5], source?.terms, source?.summary].filter(Boolean).join(" ");
    const asd = record[6] === "asd" || record[6] === "joint";
    if (asdOnly && !asd) return null;
    if (!drug && !taxon) return record[6] === "joint" ? "ASD + medication + microbiome" : "";
    const group = classByCompound[normalize(drug)];
    const relation = source?.relations?.find((item) => (!drug || termMatches(drug, item.drug) || group === item.drug) &&
      (!taxon || includesTerm(taxon, item.taxon) || includesTerm(item.taxon, taxon)));
    if (relation) {
      const exposure = relation.level === "class" ? "Drug class" : "Named drug";
      return `${exposure} / ${relation.rank}-level / ASD cohort`;
    }
    if ((!drug || includesTerm(text, drug)) && (!taxon || includesTerm(text, taxon))) {
      return source?.relations ? "Terms found; no matched association" : "Catalogue text match";
    }
    return null;
  }

  const analysisSections = {microbe:"Microbial identity and taxonomic context",drug:"Compound identity and database context",interaction:"Drug–microbe interaction evidence", interpretation: "Interpretation of the study findings", asdEvidence: "Relationship to autism spectrum disorder", gaps: "Limitations", conclusion: "Conclusion" };
  const api = { featureNames, sourceNames, profile, analysisSections, getPairReport, classifyPaper, publishedEvidence };
  if (typeof module === "undefined") window.atlasPairReport = api;
  else module.exports = api;
})();
