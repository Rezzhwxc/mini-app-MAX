export type Product = {
  code: string | number;
  name?: string;
  price?: number | string;
  category?: string;
  image?: string;
  description?: string;
  [key: string]: unknown;
};

export type CartItem = {
  code: string;
  name: string;
  price: number;
  qty: number;
  category: string;
  image: string;
  hasImage?: boolean;
};

export type Location = {
  code: string;
  name: string;
  territory: string;
};

export type OrderItem = {
  code?: string | number;
  name?: string;
  price?: number | string;
  qty?: number | string;
  sum?: number | string;
  category?: string;
  image?: string;
  [key: string]: unknown;
};

export type Order = {
  orderId?: string | number;
  orderNumber?: string | number;
  date?: string;
  status?: unknown;
  statusName?: unknown;
  state?: unknown;
  cabinet?: string;
  comment?: string;
  orderComment?: string;
  total?: number | string;
  items?: OrderItem[];
  [key: string]: unknown;
};

export type SessionInfo = {
  authorized: boolean;
  employeeId?: string;
  authMethod?: 'max' | 'code' | string;
};

export type AuthMethod = 'max' | 'code';

export type AuthState =
  | { status: 'loading' }
  | { status: 'unauthorized'; mode: 'fallback' | 'max-bind' }
  | { status: 'authorized'; employeeId: string; authMethod: AuthMethod };
