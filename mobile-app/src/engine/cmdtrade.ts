import * as T from "./trade";
import { wrap } from "./remote";
export * from "./trade";
export const buyStock = wrap("buyStock", T.buyStock, (uid: string, id: string, qty: number) => ({ uid, id, qty }));
export const instantSell = wrap("instantSell", T.instantSell, (uid: string, id: string, qty: number, premium: boolean) => ({ uid, id, qty, premium }));
export const listOnline = wrap("listOnline", T.listOnline, (uid: string, id: string, qty: number, ratio: number) => ({ uid, id, qty, ratio }));
export const cancelListing = wrap("cancelListing", T.cancelListing, (uid: string, lid: number) => ({ uid, lid }));
