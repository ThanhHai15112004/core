export type DemoInvoiceStatus = 'paid' | 'open' | 'failed';

export interface DemoInvoiceRow {
  id: string;
  invoice: string;
  customer: string;
  date: string;
  dateSort: number;
  amount: number;
  status: DemoInvoiceStatus;
}

export const INITIAL_INVOICE_ROWS: readonly DemoInvoiceRow[] = [
  { id: 'inv-914', invoice: 'INV-2026-0914', customer: 'Northwind Studio', date: '28 Sep 2026', dateSort: 20260928, amount: 89, status: 'paid' },
  { id: 'inv-913', invoice: 'INV-2026-0913', customer: 'Vela Labs', date: '27 Sep 2026', dateSort: 20260927, amount: 249, status: 'paid' },
  { id: 'inv-912', invoice: 'INV-2026-0912', customer: 'Tallyworks', date: '26 Sep 2026', dateSort: 20260926, amount: 29, status: 'open' },
  { id: 'inv-911', invoice: 'INV-2026-0911', customer: 'Harbor & Co', date: '25 Sep 2026', dateSort: 20260925, amount: 101, status: 'paid' },
  { id: 'inv-910', invoice: 'INV-2026-0910', customer: 'Juniper Health', date: '24 Sep 2026', dateSort: 20260924, amount: 89, status: 'failed' },
  { id: 'inv-909', invoice: 'INV-2026-0909', customer: 'Ostrom Legal', date: '23 Sep 2026', dateSort: 20260923, amount: 499, status: 'paid' },
  { id: 'inv-908', invoice: 'INV-2026-0908', customer: 'Kite Robotics', date: '22 Sep 2026', dateSort: 20260922, amount: 178, status: 'open' },
  { id: 'inv-907', invoice: 'INV-2026-0907', customer: 'Northwind Studio', date: '20 Sep 2026', dateSort: 20260920, amount: 320, status: 'paid' },
  { id: 'inv-906', invoice: 'INV-2026-0906', customer: 'Vela Labs', date: '19 Sep 2026', dateSort: 20260919, amount: 145, status: 'paid' },
  { id: 'inv-905', invoice: 'INV-2026-0905', customer: 'Harbor & Co', date: '18 Sep 2026', dateSort: 20260918, amount: 64, status: 'open' },
  { id: 'inv-904', invoice: 'INV-2026-0904', customer: 'Kite Robotics', date: '17 Sep 2026', dateSort: 20260917, amount: 410, status: 'paid' },
  { id: 'inv-903', invoice: 'INV-2026-0903', customer: 'Juniper Health', date: '15 Sep 2026', dateSort: 20260915, amount: 195, status: 'paid' },
  { id: 'inv-902', invoice: 'INV-2026-0902', customer: 'Tallyworks', date: '14 Sep 2026', dateSort: 20260914, amount: 72, status: 'failed' },
  { id: 'inv-901', invoice: 'INV-2026-0901', customer: 'Ostrom Legal', date: '13 Sep 2026', dateSort: 20260913, amount: 540, status: 'paid' },
  { id: 'inv-900', invoice: 'INV-2026-0900', customer: 'Northwind Studio', date: '11 Sep 2026', dateSort: 20260911, amount: 129, status: 'paid' },
  { id: 'inv-899', invoice: 'INV-2026-0899', customer: 'Vela Labs', date: '10 Sep 2026', dateSort: 20260910, amount: 280, status: 'open' },
  { id: 'inv-898', invoice: 'INV-2026-0898', customer: 'Harbor & Co', date: '09 Sep 2026', dateSort: 20260909, amount: 95, status: 'paid' },
  { id: 'inv-897', invoice: 'INV-2026-0897', customer: 'Kite Robotics', date: '08 Sep 2026', dateSort: 20260908, amount: 215, status: 'paid' },
  { id: 'inv-896', invoice: 'INV-2026-0896', customer: 'Juniper Health', date: '06 Sep 2026', dateSort: 20260906, amount: 112, status: 'paid' },
  { id: 'inv-895', invoice: 'INV-2026-0895', customer: 'Ostrom Legal', date: '05 Sep 2026', dateSort: 20260905, amount: 390, status: 'open' },
  { id: 'inv-894', invoice: 'INV-2026-0894', customer: 'Tallyworks', date: '04 Sep 2026', dateSort: 20260904, amount: 49, status: 'paid' },
  { id: 'inv-893', invoice: 'INV-2026-0893', customer: 'Northwind Studio', date: '02 Sep 2026', dateSort: 20260902, amount: 168, status: 'paid' },
  { id: 'inv-892', invoice: 'INV-2026-0892', customer: 'Vela Labs', date: '01 Sep 2026', dateSort: 20260901, amount: 310, status: 'paid' },
];
