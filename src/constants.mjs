export const MUSCLE_GROUPS = [
  { id: 'klatka', label: 'Klatka' },
  { id: 'plecy', label: 'Plecy' },
  { id: 'nogi', label: 'Nogi' },
  { id: 'barki', label: 'Barki' },
  { id: 'ramiona', label: 'Ramiona' },
  { id: 'brzuch', label: 'Brzuch' },
];

export const MUSCLE_GROUP_IDS = new Set(MUSCLE_GROUPS.map((g) => g.id));

export const REST_PRESETS_SECONDS = [60, 90, 120, 180];

export const BACKUP_SCHEMA_VERSION = 1;
