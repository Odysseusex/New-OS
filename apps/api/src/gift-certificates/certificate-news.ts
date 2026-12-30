import { EventEmitter } from "events";

// What has just happened to gift certificates, told after the commit. A plain in-process emitter: a sale
// spends them and a return makes them, and neither may depend on the module that writes to Telegram
// (that one already depends on sales). Nobody listening = nothing happens.
export interface CertificateNews {
  kind: "SOLD" | "USED" | "CANCELLED" | "REISSUED";
  organizationId: string;
  // Either the certificates themselves or the sale that spent them.
  ids?: string[];
  usedSaleId?: string;
}

const emitter = new EventEmitter();
emitter.setMaxListeners(0);

export const tellCertificateNews = (news: CertificateNews): void => void emitter.emit("news", news);

export function onCertificateNews(listener: (news: CertificateNews) => void): () => void {
  emitter.on("news", listener);
  return () => void emitter.off("news", listener);
}
