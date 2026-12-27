"use strict";

const researchAtlas = {
  // Each entry is a public, editorially curated evidence summary, not a model output.
  sources: [
    { id: 41952964, year: 2026, by: "Peñalba et al.", journal: "Frontiers in Microbiomes", type: "human", topic: "joint",
      title: "Gut microbiota and its association with gastrointestinal symptoms and pharmacological treatments in a sibling-matched cohort with autism spectrum disorder",
      terms: "autism asd medication antipsychotic Akkermansia methylphenidate melatonin Negativibacillus sibling cohort",
      relations: [{drug: "antipsychotics", level: "class", taxon: "Akkermansia", rank: "genus"}, {drug: "melatonin", level: "compound", taxon: "Negativibacillus", rank: "genus"}, {drug: "methylphenidate", level: "compound", taxon: "Negativibacillus", rank: "genus"}],
      summary: "A sibling-matched cross-sectional ASD cohort linked antipsychotic use to lower abundance of the genus Akkermansia. Melatonin and methylphenidate were associated with enrichment of the genus Negativibacillus. These observational associations do not establish treatment effects or validate a strain-specific prediction." },
    { id: 34767757, year: 2021, by: "Yap et al.", journal: "Cell", type: "human", topic: "asd",
      title: "Autism-related dietary preferences mediate autism-gut microbiome associations",
      terms: "autism asd diet food stool confounding children 自闭症 孤独症 饮食",
      summary: "In a human stool metagenomics cohort, dietary preferences and stool characteristics helped explain autism–microbiome associations; direct associations with diagnosis were limited." },
    { id: 38977906, year: 2024, by: "Su et al.", journal: "Nature Microbiology", type: "human", topic: "asd",
      title: "Multikingdom and functional gut microbiota markers for autism spectrum disorder",
      terms: "autism asd shotgun biomarkers diagnosis children cohort 自闭症 孤独症 菌群",
      summary: "An observational study in children identified taxonomic and functional microbial markers associated with ASD. These associations do not establish causality or a routine diagnostic test." },
    { id: 37365313, year: 2023, by: "Morton et al.", journal: "Nature Neuroscience", type: "human", topic: "asd",
      title: "Multi-level analysis of the gut-brain axis shows autism spectrum disorder-associated molecular and microbial profiles",
      terms: "autism asd meta analysis gut brain molecular multi-omics 自闭症 孤独症",
      summary: "The analysis integrated microbiome and molecular profiles to identify ASD-associated patterns across studies; it does not by itself establish a causal pathway." },
    { id: 41476057, year: 2026, by: "Wu et al.", journal: "Nature Communications", type: "human", topic: "asd",
      title: "Distinct diet-microbiome associations in autism spectrum disorder",
      terms: "autism asd diet children nutrition stool cohort 自闭症 饮食",
      summary: "An observational comparison found differing relationships between diet and gut microbial profiles among children with and without ASD." },
    { id: 26440540, year: 2015, by: "Bahr et al.", journal: "Translational Psychiatry", type: "human", topic: "drug",
      title: "Use of the second-generation antipsychotic, risperidone, and secondary weight gain are associated with an altered gut microbiota in children",
      terms: "risperidone medication weight pediatric psychiatric 利培酮",
      summary: "A pediatric psychiatric cohort showed associations between risperidone exposure, microbial composition and weight gain. The cohort was not an ASD-specific efficacy study." },
    { id: 29555994, year: 2018, by: "Maier et al.", journal: "Nature", topic: "drug", referenceTitle: "Extensive impact of non-antibiotic drugs on human gut bacteria", terms: "medication drug growth antibiotic bacteria inhibition culture in vitro 药物 生长 菌",
      summary: "A large in vitro screen measured drug-associated growth changes in representative human gut bacteria. An effect under assay conditions does not measure patient outcomes." },
    { id: 34497420, by: "Klünemann et al.", topic: "drug", terms: "bioaccumulation drug uptake metabolism bacteria medication 药物",
      summary: "Some gut bacteria accumulated therapeutic drugs without necessarily transforming them, illustrating a mechanism distinct from simple growth inhibition." },
    { id: 31953381, by: "Vich Vila et al.", topic: "drug", terms: "medication exposure human cohort association population antibiotic 人群 药物 队列",
      summary: "Human metagenomic cohorts linked medication use with microbiome composition and function. The population-level associations are not evidence of ASD-specific treatment outcomes." },
    { id: 38233648, by: "Ricaurte et al.", topic: "drug", terms: "transcriptomic RNA sequencing drug bacterial mechanism 转录组",
      summary: "Bacterial transcriptomic measurements across many drug–bacterium pairs provided clues to how therapeutic compounds perturb bacterial programs." },
    { id: 37330560, by: "Algavi and Borenstein", topic: "drug", terms: "models prediction predict evaluation drug growth scores validation 预测 模型",
      summary: "Computational modelling used drug and bacterial information to predict microbiome impact; model outputs and measured responses are different levels of evidence." },
    { id: 41253145, by: "Shi et al.", topic: "drug", terms: "community culture gut nutrition nutrients drug growth 群落 药物",
      summary: "Experiments in gut microbial communities linked nutrient competition to community restructuring under drug perturbation. Community responses need not match single-strain growth responses." },
  ],
};

researchAtlas.normalize = (s) => String(s).toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "");
researchAtlas.retrieve = (question) => {
  const q = researchAtlas.normalize(question);
  const compound = ["carbenicillin", "buclizine", "risperidone", "利培酮"].find((name) => q.includes(name));
  const knownChinese = ["自闭症", "孤独症", "饮食", "菌群", "药物", "利培酮", "模型", "预测", "转录组", "队列", "生长"];
  const words = [...new Set([...(q.match(/[a-z0-9]{3,}/g) || []), ...knownChinese.filter((word) => q.includes(word))])]
    .filter((word) => !["the", "and", "for", "what", "with", "about", "does", "how", "show", "compare", "can", "tell", "are"].includes(word));
  const score = (src) => {
    const value = researchAtlas.normalize([src.by, src.title || "", src.terms, src.summary].join(" "));
    if (compound && !value.includes(compound) && !q.includes(String(src.id))) return 0;
    return (q.includes(String(src.id)) ? 40 : 0) + words.reduce((n, word) => n + (value.includes(word) ? 1 : 0), 0) +
      (compound ? 3 : 0) +
      (src.topic === "asd" && /autism|\basd\b|自闭|孤独/.test(q) ? 3 : 0);
  };
  return researchAtlas.sources.map((src) => [score(src), src]).filter(([rank]) => rank >= 2)
    .sort((a, b) => b[0] - a[0]).slice(0, 5).map(([, src]) => src);
};

if (typeof module !== "undefined") module.exports = researchAtlas;
else window.researchAtlas = researchAtlas;
