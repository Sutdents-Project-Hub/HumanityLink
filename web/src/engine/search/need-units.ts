// No imports here: the page uses these lists directly, and everything else in the engine stays in the worker.

/** What a person can ask for. Adapters, converters, interpreters, receivers and companions follow from the plan. */
export const askable = ['laptop', 'teaching', 'room', 'screen', 'power', 'internet', 'home-help'] as const
/** What one unit means. The capability decides it, so neither a reader nor a person can mix units. */
export const needUnits = {
  laptop: 'laptops', teaching: 'learner places', room: 'rooms', screen: 'screens', power: 'site supply', internet: 'site connection', 'home-help': 'homes',
} as const satisfies Record<(typeof askable)[number], string>
