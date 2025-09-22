// Configuración de la app y la capa de datos
// Para producción móvil con Realm, cambia useRealm a true y define realmAppId
window.APP_CONFIG = {
  // Si es true, intentará usar MongoDB Realm (realm-web). Requiere APP ID
  useRealm: false,
  realmAppId: '',
  // Retención de datos locales (en días) para registros eliminados lógicamente
  dataRetentionDays: 365,
  // Namespace para claves en storage
  storageNamespace: 'collection-system'
};
