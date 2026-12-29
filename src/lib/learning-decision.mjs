export function decisionPrompt(decision) {
  if (decision.includes('?')) return { question: decision, action: null };
  return {
    question: 'What would you do next, and what evidence would justify your decision?',
    action: decision,
  };
}
