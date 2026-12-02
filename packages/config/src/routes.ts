const ROOTS = {
  DASHBOARD: "/cabinet",
  AUTH: "/auth",
  SETTINGS: "/cabinet/settings",
  PARTS: "/cabinet/parts",
  ORDERS: "/cabinet/orders",
  CHECKOUT: "/cabinet/checkout",
} as const;

export const paths = {
  dashboard: {
    root: ROOTS.DASHBOARD,
  },
  parts: {
    root: ROOTS.PARTS,
  },
  orders: {
    root: ROOTS.ORDERS,
    byId: (id: string) => `${ROOTS.ORDERS}/${id}` as const,
  },
  checkout: {
    root: ROOTS.CHECKOUT,
    byId: (
      partId: string,
      options: { materialId?: string; quantity?: number } = {},
    ) => {
      const search = new URLSearchParams();
      if (options.materialId) search.set("material", options.materialId);
      if (options.quantity) search.set("quantity", String(options.quantity));
      const query = search.toString();
      return `${ROOTS.CHECKOUT}/${partId}${query ? `?${query}` : ""}` as const;
    },
  },
  auth: {
    root: ROOTS.AUTH,
    login: `${ROOTS.AUTH}/login`,
    signup: `${ROOTS.AUTH}/signup`,
    otp: `${ROOTS.AUTH}/otp`,
    forgotPassword: `${ROOTS.AUTH}/forgot-password`,
    resetPassword: `${ROOTS.AUTH}/reset-password`,
  },
  settings: {
    root: ROOTS.SETTINGS,
    profile: `${ROOTS.SETTINGS}/profile`,
    security: `${ROOTS.SETTINGS}/security`,
  },
} as const;
