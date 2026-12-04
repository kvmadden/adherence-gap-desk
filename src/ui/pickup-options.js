// Each answer maps to a refill fix the desk already offers: keep 30 days, 90 days, auto-refill or plan mail order.
// Mail order fills 90 days here, so it also needs a 90-day prescription.
export const CHOICES = [
  { key: 'keep', days: 30, answer: '“I’d like to keep 30 days.”', response: 'Keep his 30-day refill schedule. Offer auto-refill only if he wants it.', logged: 'Prefers to keep 30 days.' },
  { key: 'ninety', days: 90, answer: '“Could you ask for 90 days?”', response: 'Offer to request a 90-day prescription from his prescriber. Keep the current schedule unless the prescriber authorizes a change.', logged: 'Asked the pharmacy to request 90 days.' },
  { key: 'auto', days: 30, answer: '“Can you refill it automatically?”', response: 'Set up auto-refill on his current 30-day schedule. He keeps picking it up here.', logged: 'Asked for auto-refill on 30 days.' },
  { key: 'mail', days: 90, answer: '“Could it come by mail instead?”', response: 'Offer plan mail order. It needs a 90-day prescription, so offer to request one from his prescriber.', logged: 'Asked for plan mail order with 90 days.' },
];
export const choiceFor = (entry) => CHOICES.find(c => c.key === entry.conversation.choice) || CHOICES.find(c => c.days === entry.conversation.days);
