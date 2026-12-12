// Example questions shown on the home page. Each one is in pipeline/eval/golden.yaml, so if the index
// ever stops answering it, the weekly evaluation shows it.
export const EXAMPLE_CHIPS = [
  { label: "Banking outlet hours", q: "How many hours a day must a banking outlet provide services?" },
  { label: "Sharing card data with vendors", q: "Can card issuers share cardholder transaction data with outsourcing partners?" },
  { label: "Expected credit loss floors", q: "What are the stage 1 and stage 2 expected credit loss floors for secured retail and corporate loans?" },
  { label: "Expatriates at foreign bank branches", q: "How many expatriates can a foreign bank branch employ without RBI approval?" },
  { label: "What is the Central Fraud Registry?", q: "What is the Central Fraud Registry?" },
];
export const EXAMPLES = EXAMPLE_CHIPS.map((e) => e.q);
