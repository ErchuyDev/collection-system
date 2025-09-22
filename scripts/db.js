// Capa de datos para la app
// Implementa LocalStore (localStorage) y está preparada para integrar Realm (realm-web)

(function(){
  const NS = (window.APP_CONFIG && window.APP_CONFIG.storageNamespace) || 'collection-system';
  const KEY_CUSTOMERS = `${NS}:customers`;
  const KEY_PAYMENTS = `${NS}:payments`;
  const KEY_BOOTSTRAPPED = `${NS}:bootstrapped:v1`;

  function safeParse(json, fallback){
    try { return JSON.parse(json); } catch { return fallback; }
  }

  function nowISO(){ return new Date().toISOString(); }

  function bootstrap(){
    if (!localStorage.getItem(KEY_BOOTSTRAPPED)){
      // Si existen datos semilla definidos externamente, usarlos; si no, iniciar vacío
      const customersSeed = (typeof seed !== 'undefined' && seed.customers) ? seed.customers : [];
      const paymentsSeed = (typeof seed !== 'undefined' && seed.payments) ? seed.payments : [];
      localStorage.setItem(KEY_CUSTOMERS, JSON.stringify(customersSeed));
      localStorage.setItem(KEY_PAYMENTS, JSON.stringify(paymentsSeed));
      localStorage.setItem(KEY_BOOTSTRAPPED, '1');
    }
  }

  function genId(prefix){ return `${prefix}_${Math.random().toString(36).slice(2,10)}_${Date.now().toString(36)}`; }

  const LocalStore = {
    async init(){ bootstrap(); },

    async getCustomers(){
      const arr = safeParse(localStorage.getItem(KEY_CUSTOMERS), []);
      return Array.isArray(arr) ? arr : [];
    },

    async getPayments(){
      const arr = safeParse(localStorage.getItem(KEY_PAYMENTS), []);
      return Array.isArray(arr) ? arr : [];
    },

    async addCustomer(data){
      const list = await this.getCustomers();
      const obj = { _id: genId('c'), status: 'active', createdAt: nowISO(), updatedAt: nowISO(), ...data };
      list.push(obj);
      localStorage.setItem(KEY_CUSTOMERS, JSON.stringify(list));
      return obj;
    },

    async updateCustomer(id, updates){
      const list = await this.getCustomers();
      const idx = list.findIndex(c => c._id == id || c.id == id);
      if (idx !== -1){
        list[idx] = { ...list[idx], ...updates, updatedAt: nowISO() };
        localStorage.setItem(KEY_CUSTOMERS, JSON.stringify(list));
        return list[idx];
      }
      throw new Error('Cliente no encontrado');
    },

    async setCustomerStatus(id, status){
      return this.updateCustomer(id, { status });
    },

    async addPayment(data){
      const list = await this.getPayments();
      const obj = { _id: genId('p'), status: 'pending', createdAt: nowISO(), updatedAt: nowISO(), ...data };
      list.push(obj);
      localStorage.setItem(KEY_PAYMENTS, JSON.stringify(list));
      return obj;
    },

    async updatePaymentStatus(paymentId, status){
      const list = await this.getPayments();
      const idx = list.findIndex(p => p._id == paymentId || p.id == paymentId);
      if (idx !== -1){
        list[idx].status = status;
        list[idx].updatedAt = nowISO();
        localStorage.setItem(KEY_PAYMENTS, JSON.stringify(list));
        return list[idx];
      }
      return null;
    },

    async updatePayment(paymentId, updates){
      const list = await this.getPayments();
      const idx = list.findIndex(p => p._id == paymentId || p.id == paymentId);
      if (idx !== -1){
        list[idx] = { ...list[idx], ...updates, updatedAt: nowISO() };
        localStorage.setItem(KEY_PAYMENTS, JSON.stringify(list));
        return list[idx];
      }
      throw new Error('Pago no encontrado');
    }
  };

  // Utilidades para eliminación/retención
  LocalStore.deleteCustomer = async function(id){
    const customers = await this.getCustomers();
    const filtered = customers.filter(c => (c._id || c.id) != id);
    localStorage.setItem(KEY_CUSTOMERS, JSON.stringify(filtered));
    return true;
  };

  LocalStore.deletePaymentsByCustomer = async function(customerId){
    const payments = await this.getPayments();
    const filtered = payments.filter(p => p.customerId != customerId);
    localStorage.setItem(KEY_PAYMENTS, JSON.stringify(filtered));
    return true;
  };

  LocalStore.orphanPaymentsByCustomer = async function(customerId){
    const payments = await this.getPayments();
    const updated = payments.map(p => {
      if (p.customerId == customerId){
        return { ...p, customerId: null, clientName: 'Cliente eliminado', updatedAt: nowISO() };
      }
      return p;
    });
    localStorage.setItem(KEY_PAYMENTS, JSON.stringify(updated));
    return true;
  };

  // Eliminar pago individual por id
  LocalStore.deletePayment = async function(paymentId){
    const payments = await this.getPayments();
    const filtered = payments.filter(p => (p._id || p.id) != paymentId);
    localStorage.setItem(KEY_PAYMENTS, JSON.stringify(filtered));
    return true;
  };

  // Stub de RealmStore: estructura para futura integración
  const RealmStore = {
    async init(){ throw new Error('RealmStore no está habilitado en modo web (APP_CONFIG.useRealm=false).'); },
    async getCustomers(){ return []; },
    async getPayments(){ return []; },
    async addCustomer(){ throw new Error('No implementado'); },
    async updateCustomer(){ throw new Error('No implementado'); },
    async setCustomerStatus(){ throw new Error('No implementado'); },
    async addPayment(){ throw new Error('No implementado'); },
    async updatePaymentStatus(){ throw new Error('No implementado'); }
  };

  const activeStore = (window.APP_CONFIG && window.APP_CONFIG.useRealm) ? RealmStore : LocalStore;

  window.DataStore = activeStore;
})();
