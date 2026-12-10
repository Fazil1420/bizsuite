const GST_STATES: Record<string, string> = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan',
  '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura',
  '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand',
  '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra', '29': 'Karnataka',
  '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'Andaman & Nicobar Islands', '36': 'Telangana',
  '37': 'Andhra Pradesh', '38': 'Ladakh',
};

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export interface GstinCheckResult {
  valid: boolean;
  stateName?: string;
  pan?: string;
  message: string;
}

export function validateGstinOffline(raw: string): GstinCheckResult {
  const gstin = raw.trim().toUpperCase();
  if (!gstin) return { valid: false, message: 'Enter a 15-character GSTIN.' };
  if (gstin.length !== 15) return { valid: false, message: 'GSTIN must be exactly 15 characters.' };

  const pattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!pattern.test(gstin)) {
    return { valid: false, message: 'Invalid GSTIN format.' };
  }

  const stateCode = gstin.slice(0, 2);
  const stateName = GST_STATES[stateCode];
  if (!stateName) {
    return { valid: false, message: `Unknown state code (${stateCode}).` };
  }

  // Official GSTN Mod-36 Checksum
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const val = CHARS.indexOf(gstin[i]);
    const factor = i % 2 === 0 ? 1 : 2;
    const product = val * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }
  const expectedCheck = CHARS[(36 - (sum % 36)) % 36];

  if (gstin[14] !== expectedCheck) {
    return { valid: false, message: 'Invalid checksum digit — please recheck the GSTIN.' };
  }

  return {
    valid: true,
    stateName,
    pan: gstin.slice(2, 12),
    message: `Valid GSTIN • ${stateName} (PAN: ${gstin.slice(2, 12)})`,
  };
}

export const GST_PORTAL_SEARCH_URL = 'https://services.gst.gov.in/services/searchtp';