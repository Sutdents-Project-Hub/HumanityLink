// The words the model may answer with. They are written out here so the function loads in plain Node without the
// engine. api/read-offer.test.ts fails if these lists drift from the engine.
export const capabilityValues = ['laptop', 'teaching', 'room', 'plug-adapter', 'voltage-converter', 'power', 'internet', 'screen', 'interpreter', 'receiver', 'local-companion', 'home-help'] as const
export const countryValues = ['AUS', 'BRA', 'CAN', 'CHL', 'COL', 'DEU', 'ESP', 'FRA', 'GBR', 'GHA', 'IND', 'JPN', 'KEN', 'KOR', 'MEX', 'MWI', 'NLD', 'NZL', 'PHL', 'SGP', 'TWN', 'USA', 'ZAF'] as const
