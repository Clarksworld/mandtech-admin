import { useState, useEffect, useMemo } from 'react';
import {
  createInvoice,
  fetchInvoices,
  fetchNextInvoiceNumber,
  updateInvoiceStatus,
  sendInvoiceEmail,
  Invoice,
  LineItem as ServiceLineItem,
} from '../services/invoicingService';
import { updateCompressorRequestStatus } from '../services/compressorRequestsService';
import { updateSparePartsRequestStatus } from '../services/sparePartsRequestsService';
import { updateLeasingRequestStatus } from '../services/leasingRequestsService';
import { updateLubricantRequestStatus } from '../services/lubricantsRequestsService';
import { ordersService } from '../services/ordersService';
import { updateInquiryStatus } from '../services/enquiriesService';
import { fetchSignatureSettings, updateSignatureSettings } from '../services/settingsService';
import { releaseQuoteRequest } from '../services/quoteClaimService';
import { API_BASE_URL } from '../services/api';
import { MandtechLogo } from '../components/Logo';
import { BrandLogosFooter, DEFAULT_PARTNERS, type PartnerBrand } from '../components/BrandLogosFooter';
import { numberToWordsNaira } from '../utils/numberToWords';
import type { InitialQuotationData } from '../services/types';
import type { TabType } from '../components/Layout';

export type TemplateMode = 'parts' | 'leasing';

export interface QuotationRow {
  id: string;
  productNo: string;
  description: string;
  qty: number;
  cfm?: number;
  dailyRatePerCfm?: number;
  unitPrice: number;
  amount: number;
  isService?: boolean;
}

const DEFAULT_BANK_DETAILS = `Mandtech Services Limited
Sterling Bank Plc - 01433839162`;

const DEFAULT_TAX_ID = '33865000001';

export interface CompanyInvoiceProfile {
  logoUrl: string;
  rcNumber: string;
  distributorTagline: string;
  companyName: string;
  companyAddress: string;
  companyEmail: string;
  salesPhone: string;
}

export const DEFAULT_COMPANY_PROFILE: CompanyInvoiceProfile = {
  logoUrl: '',
  rcNumber: 'RC - 9324886',
  distributorTagline: 'DISTRIBUTORS OF DENAIR AIR COMPRESSORS IN NIGERIA',
  companyName: 'MANDTECH SERVICES LIMITED',
  companyAddress: '54 Old Refinery road, Elelenwo, Port-Harcourt',
  companyEmail: 'mandtechserviceslimited@gmail.com',
  salesPhone: '08186538644',
};

const COMPANY_PROFILE_STORAGE_KEY = 'mandtech_invoice_company_profile';
const PARTNERS_STORAGE_KEY = 'mandtech_invoice_partners';

const LEASING_TERMS = [
  'Customer is hereby referred to as the Customer and the MANDTECH SERVICES LTD shall be called the Contractor.',
  'Customer shall be responsible for the Mobilization & De-Mobilization of the equipment / materials back to base in good condition. The health, safety, security & accomodation of the compressor / materials & the operator is the responsibility of the customer during the tenure of usage & Required Maintenance as recommended by OEM, using only OEM provided spares.',
  'Rentals STARTS counting from the day/date of mobilization out from Mandtech Yard, and ENDS on the day/date of return of equipment or materials to Mandtech Yard',
  'Our equipments come with an operator who shall be duely accomodated and cared for (If at Offshore Location) by Customer.',
  'Payment is Upfront of 30days/Monthly basis (for tenures up to 30days) and 7days/Weekly basis (for tenures less than 30days)',
  'Customer shall be responsible for all community related issues during the Mobilization & De-Mobilization of the equipment back to base.',
  'Days where any Strikes, Labor disputes or any other problems that interferes and stops the equipment from working, are chargeable at the normal daily rate.',
  'Any Damages to our equipments arising from usage, labor disputes, workers strike, unauthorized operation, or community related issues, the customer will be charged directly with the replacement or repair cost. (Equipment is to be Operated by Mandtech Services Trained Operator ONLY)',
  'Any additional days after completion of work wherein our equipment has not been demobilized to our base successfully, our daily rate shall apply.',
  'Any Increase in tenure of Usage of our equipment should be communicated seven days (7) ahead of the elapse of previous tenure, for proper planning.',
  'Once payment is received from customer for this contract, it is deemed that the terms stated herein has been accepted and is binding by law.',
];

const PARTS_TERMS = [
  'PAYMENT : 100% DOWN PAYMENT & ISSUE OF LPO',
  'DELIVERY : TO BE DELIVERED WITHIN 21 WORKING DAYS AFTER 100% PAYMENT RECEIPT',
  'SERVICE/COMMISSIONING/REPAIRS: TO BE CARRIED OUT ON DELIVERY OR AS AGREED UPON BY CUSOMER & VENDOR',
  'NOTE: Any item/items needed to close this order which is not included in this quote will be quoted for in a separate quote.',
];

function fallbackPreviewDocNumber(mode: TemplateMode, type: 'INVOICE' | 'QUOTATION' = 'INVOICE'): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const yymmdd = `${yy}${mm}${dd}`;
  if (mode === 'leasing') return `ELC${yymmdd}01`;
  if (type === 'QUOTATION') return `QT${yymmdd}01`;
  return `IV${yymmdd}01`;
}

interface InvoicingPageProps {
  initialData?: InitialQuotationData | null;
  onClearInitialData?: () => void;
  onNavigate?: (tab: TabType) => void;
}

export default function InvoicingPage({ initialData, onClearInitialData, onNavigate }: InvoicingPageProps = {}) {
  // Company Letterhead & Branding Profile (persisted across sessions)
  const [companyProfile, setCompanyProfile] = useState<CompanyInvoiceProfile>(() => {
    try {
      const saved = localStorage.getItem(COMPANY_PROFILE_STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_COMPANY_PROFILE, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.warn('Failed to load company profile from storage', e);
    }
    return DEFAULT_COMPANY_PROFILE;
  });

  const [showCompanySettings, setShowCompanySettings] = useState(false);

  const updateCompanyProfile = (field: keyof CompanyInvoiceProfile, value: string) => {
    setCompanyProfile((prev) => {
      const updated = { ...prev, [field]: value };
      try {
        localStorage.setItem(COMPANY_PROFILE_STORAGE_KEY, JSON.stringify(updated));
      } catch (e) {
        console.warn('Failed to persist company profile', e);
      }
      return updated;
    });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Logo file size must be less than 2MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCompanyProfile('logoUrl', reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = () => {
    updateCompanyProfile('logoUrl', '');
  };

  const handleResetCompanyProfile = () => {
    if (window.confirm('Reset all company header details and logo back to defaults?')) {
      setCompanyProfile(DEFAULT_COMPANY_PROFILE);
      try {
        localStorage.removeItem(COMPANY_PROFILE_STORAGE_KEY);
      } catch {}
    }
  };

  // Partner Brands in Footer
  const [partners, setPartners] = useState<PartnerBrand[]>(() => {
    try {
      const saved = localStorage.getItem(PARTNERS_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to load partners from storage', e);
    }
    return DEFAULT_PARTNERS;
  });

  const [showPartnerSettings, setShowPartnerSettings] = useState(false);
  const [showAddPartnerModal, setShowAddPartnerModal] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPartnerType, setNewPartnerType] = useState<'styled-text' | 'image' | 'badge'>('styled-text');
  const [newPartnerTextColor, setNewPartnerTextColor] = useState('#D92D20');
  const [newPartnerLogoUrl, setNewPartnerLogoUrl] = useState('');

  const savePartners = (updatedList: PartnerBrand[]) => {
    setPartners(updatedList);
    try {
      localStorage.setItem(PARTNERS_STORAGE_KEY, JSON.stringify(updatedList));
    } catch (e) {
      console.warn('Failed to persist partners', e);
    }
  };

  const togglePartner = (id: string) => {
    savePartners(
      partners.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))
    );
  };

  const removePartner = (id: string) => {
    savePartners(partners.filter((p) => p.id !== id));
  };

  const resetPartners = () => {
    if (window.confirm('Reset all partner brand logos back to standard defaults?')) {
      setPartners(DEFAULT_PARTNERS);
      try {
        localStorage.removeItem(PARTNERS_STORAGE_KEY);
      } catch {}
    }
  };

  const handleAddCustomPartner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartnerName.trim()) return;

    const newPartner: PartnerBrand = {
      id: `partner-${Date.now()}`,
      name: newPartnerName.trim(),
      enabled: true,
      type: newPartnerType,
      logoUrl: newPartnerLogoUrl || undefined,
      textColor: newPartnerTextColor,
      customStyle: newPartnerType === 'styled-text' ? 'font-black text-xs tracking-tight' : undefined,
    };

    savePartners([...partners, newPartner]);
    setNewPartnerName('');
    setNewPartnerLogoUrl('');
    setShowAddPartnerModal(false);
  };

  const handlePartnerImageUpload = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Logo size must be less than 2MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        savePartners(
          partners.map((p) => (p.id === id ? { ...p, logoUrl: reader.result as string, type: 'image' } : p))
        );
      }
    };
    reader.readAsDataURL(file);
  };

  // Template Mode & Document Title
  const [templateMode, setTemplateMode] = useState<TemplateMode>('parts');
  const [docHeading, setDocHeading] = useState<'INVOICE' | 'QUOTATION'>('INVOICE');

  // Customer / Recipient
  const [attentionName, setAttentionName] = useState('MRS ULOMA DIRIYAI');
  const [companyName, setCompanyName] = useState('OASIS PREFORMS SYNERGY LTD');
  const [deliveryAddress, setDeliveryAddress] = useState('REDEMPTION DRIVE, (BEHIND COCACOLA)');
  const [city, setCity] = useState('PORT HARCOURT');
  const [state, setState] = useState('RIVERS STATE');
  const [contactPhone, setContactPhone] = useState('08188888207');
  const [contactEmail, setContactEmail] = useState('uloma.diriyai@oasispreform.com');

  // Document Metadata & Sequential Numbering State
  const [currentInvoiceId, setCurrentInvoiceId] = useState<string | null>(null);
  const [isCustomDocNumber, setIsCustomDocNumber] = useState(false);
  const [fetchingNextNo, setFetchingNextNo] = useState(false);
  const [documentNo, setDocumentNo] = useState(() => fallbackPreviewDocNumber('parts', 'INVOICE'));
  const [docDate, setDocDate] = useState(() => {
    const d = new Date();
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  });
  const [yourRef, setYourRef] = useState('');
  const [taxId, setTaxId] = useState(DEFAULT_TAX_ID);
  const [bankDetails, setBankDetails] = useState(DEFAULT_BANK_DETAILS);

  // Letter Opening / Salutation
  const [salutationOpening, setSalutationOpening] = useState(
    'Sequel to your request by calls for the OVERHAUL of your Atlas Copco GA15FF Air Compressor Spares\nFind below our Invoice, as we look forward to offer the best of our service.'
  );

  // Table Sub-header Band
  const [tableScopeTitle, setTableScopeTitle] = useState(
    'SUPPLY OF SPARES FOR ATLAS COPCO AIR COMPRESSOR'
  );

  // Parts Table Rows
  const [partsRows, setPartsRows] = useState<QuotationRow[]>([
    { id: 'r1', productNo: '1092 2002 83', description: 'AIR FILTER', qty: 1, unitPrice: 45017, amount: 45017 },
    { id: 'r2', productNo: '1092 2002 88', description: 'OIL FILTER KIT', qty: 1, unitPrice: 65811, amount: 65811 },
    { id: 'r3', productNo: '1092 2002 89', description: 'OIL SEPARATOR KIT', qty: 1, unitPrice: 298813, amount: 298813 },
    { id: 'r4', productNo: '2902 0161 00', description: 'UNLOADER VALVE KIT', qty: 1, unitPrice: 302131, amount: 302131 },
    { id: 'r5', productNo: '2901 1399 00', description: 'MPV KIT', qty: 1, unitPrice: 125118, amount: 125118 },
    { id: 'r6', productNo: '2901 1616 00', description: 'THERMOSTAT VALVE KIT', qty: 1, unitPrice: 65720, amount: 65720 },
    { id: 'r7', productNo: '4', description: 'OIL SEAL KIT', qty: 1, unitPrice: 219118, amount: 219118 },
    { id: 'r8', productNo: '5', description: 'SET OF REPLACEMENT BEARINGS', qty: 1, unitPrice: 927810, amount: 927810 },
    { id: 'r9', productNo: '6', description: 'SET OF REPLACEMENT SEALS', qty: 1, unitPrice: 115108, amount: 115108 },
    { id: 'r10', productNo: '7', description: 'CARBON FLUSH FLUID 10L', qty: 1, unitPrice: 251400, amount: 251400 },
    { id: 'r11', productNo: '1630 2041 20', description: 'RSF ULTRA 20L', qty: 1, unitPrice: 850000, amount: 850000 },
    { id: 'r12', productNo: '8', description: 'SERVICE CHARGE', qty: 1, unitPrice: 600000, amount: 600000, isService: true },
    { id: 'r13', productNo: '9', description: 'OUTSTATION (2 ENGINEERS 2 NIGHTS)', qty: 1, unitPrice: 0, amount: 0, isService: true },
    { id: 'r14', productNo: '10', description: 'LOGISTICS (To & From Office Lumpsum )', qty: 1, unitPrice: 50000, amount: 50000, isService: true },
  ]);

  // Leasing Table Rows
  const [leasingRows, setLeasingRows] = useState<QuotationRow[]>([
    {
      id: 'l1',
      productNo: '1',
      description: 'LEASING OF ATLAS COPCO GA37+ AIR COMPRESSOR with 15m 35mm2 4-core Electrical Cable, 20m Air Hoses (20bar), and Fittings, etc',
      qty: 1,
      cfm: 254,
      dailyRatePerCfm: 1000,
      unitPrice: 254000,
      amount: 254000,
    },
    {
      id: 'l2',
      productNo: '2',
      description: 'MOBILIZATION/DE-MOBILIZATION (Handled by Customer)',
      qty: 0,
      cfm: 0,
      dailyRatePerCfm: 0,
      unitPrice: 0,
      amount: 0,
    },
    {
      id: 'l3',
      productNo: '3',
      description: 'OPERATOR CHARGES',
      qty: 1,
      cfm: 1,
      dailyRatePerCfm: 20000,
      unitPrice: 20000,
      amount: 20000,
      isService: true,
    },
  ]);

  // Leasing Specifics
  const [commencementDate, setCommencementDate] = useState('7TH September 2026');
  const [discountedDailyOffer, setDiscountedDailyOffer] = useState<number>(120000);
  const [discountOfferDesc, setDiscountOfferDesc] = useState(
    'DISCOUNTED DAILY OFFER (BASED ON REQUESTED GA15 with 120CFM @ 10bar)'
  );
  const [leasingTermsList, setLeasingTermsList] = useState<string[]>(LEASING_TERMS);

  // Parts Terms
  const [partsTermsList, setPartsTermsList] = useState<string[]>(PARTS_TERMS);

  // Amount in words manual override toggle
  const [useCustomWords, setUseCustomWords] = useState(false);
  const [customWords, setCustomWords] = useState('');

  // Signature state & backend persistence
  const [showSignature, setShowSignature] = useState(true);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [signerName, setSignerName] = useState('');
  const [signerTitle, setSignerTitle] = useState('');
  const [signatureSaving, setSignatureSaving] = useState(false);
  const [signatureStatusMsg, setSignatureStatusMsg] = useState<string | null>(null);

  // Saving / Database states
  const [saving, setSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
  const [pastInvoices, setPastInvoices] = useState<Invoice[]>([]);

  // Sending Modal states
  const [showSendModal, setShowSendModal] = useState(false);
  const [sendMethod, setSendMethod] = useState<'both' | 'whatsapp' | 'email'>('both');

  // Active Rows
  const activeRows = templateMode === 'leasing' ? leasingRows : partsRows;

  // Subtotals & Taxes
  const subtotal = useMemo(() => {
    return activeRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  }, [activeRows]);

  const vatAmount = useMemo(() => {
    return Math.round(subtotal * 0.075 * 100) / 100;
  }, [subtotal]);

  // Total
  const total = useMemo(() => {
    if (templateMode === 'leasing' && discountedDailyOffer > 0) {
      // In leasing contract image: total offer shown as discounted daily rate
      return discountedDailyOffer;
    }
    return subtotal + vatAmount;
  }, [templateMode, discountedDailyOffer, subtotal, vatAmount]);

  // Auto amount in words
  const autoWords = useMemo(() => {
    return numberToWordsNaira(total);
  }, [total]);

  const effectiveWords = useCustomWords ? customWords : autoWords;

  // Number formatting: Nigerian standard with commas and 2 decimals
  const fmtNumber = (val: number | undefined | null) => {
    if (val === undefined || val === null || isNaN(val)) return '0.00';
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val);
  };

  const refreshNextDocNumber = async (mode: TemplateMode, heading: 'INVOICE' | 'QUOTATION') => {
    setFetchingNextNo(true);
    const docType: 'quotation' | 'invoice' = heading === 'QUOTATION' ? 'quotation' : 'invoice';
    try {
      const res = await fetchNextInvoiceNumber(docType, mode);
      if (res?.data?.invoice_number) {
        setDocumentNo(res.data.invoice_number);
      }
    } catch {
      setDocumentNo(fallbackPreviewDocNumber(mode, heading));
    } finally {
      setFetchingNextNo(false);
    }
  };

  // Sync Storefront Request or Existing Quotation when received (must run BEFORE auto-seq effect)
  useEffect(() => {
    if (initialData) {
      const existingInvId = initialData.existingInvoiceId || null;
      const existingDocNo = initialData.existingInvoiceNumber || null;
      setCurrentInvoiceId(existingInvId);
      setIsCustomDocNumber(Boolean(existingDocNo));

      const companyUpper = (initialData.companyName || '').toUpperCase();
      const targetMode: TemplateMode =
        initialData.sourceType === 'leasing' || initialData.sourceType === 'compressor' ? 'leasing' : 'parts';
      const targetHeading: 'INVOICE' | 'QUOTATION' =
        initialData.docType === 'invoice' ? 'INVOICE' : 'QUOTATION';

      setTemplateMode(targetMode);
      setDocHeading(targetHeading);

      if (existingDocNo) {
        setDocumentNo(existingDocNo);
      }

      if (targetMode === 'leasing') {
        setTableScopeTitle(`EQUIPMENT LEASING CONTRACT FOR ${companyUpper || 'FLEET LEASING'}`);
        setSalutationOpening(
          `Dear Sir,\nWe appreciate your enquiry, and hereby present our quotation for the Lease of our ${
            initialData.products?.[0]?.productName || 'Air Compressor'
          } for use at your site (${initialData.companyAddress || 'Factory Base'}). We look forward to offer the best of our Service.`
        );
      } else {
        setTableScopeTitle(`SUPPLY OF SPARES & SERVICE FOR ${companyUpper || 'COMPRESSOR FLEET'}`);
        setSalutationOpening(
          `Dear Sir,\nSequel to your request for ${
            initialData.products?.[0]?.productName || 'equipment spare parts & service'
          },\nFind below our ${targetHeading === 'QUOTATION' ? 'Quotation' : 'Invoice'}, as we look forward to offer the best of our service.`
        );
      }

      if (initialData.contactPerson) setAttentionName(initialData.contactPerson.toUpperCase());
      if (initialData.companyName) setCompanyName(companyUpper);
      if (initialData.companyAddress) setDeliveryAddress(initialData.companyAddress.toUpperCase());
      if (initialData.contactNumber) setContactPhone(initialData.contactNumber);
      if (initialData.companyEmail) setContactEmail(initialData.companyEmail);
      if (initialData.yourRef) setYourRef(initialData.yourRef);

      if (initialData.products && initialData.products.length > 0) {
        if (initialData.sourceType === 'leasing' || initialData.sourceType === 'compressor') {
          if (existingInvId) {
            setLeasingRows(
              initialData.products.map((p, idx) => ({
                id: `init_l_${idx}_${Date.now()}`,
                productNo: p.partNumber || `${idx + 1}`,
                description: p.productName.toUpperCase(),
                qty: p.qty || 1,
                unitPrice: p.unitPrice || 0,
                amount: (p.qty || 1) * (p.unitPrice || 0),
                isService: Boolean(p.isService),
              }))
            );
          } else {
            setLeasingRows([
              {
                id: `l_init_1`,
                productNo: '1',
                description: `LEASING OF ${initialData.products[0].productName.toUpperCase()} with Electrical Cable, Air Hoses (20bar), and Fittings, etc`,
                qty: 1,
                cfm: 250,
                dailyRatePerCfm: 1000,
                unitPrice: 250000,
                amount: 250000,
              },
              {
                id: `l_init_2`,
                productNo: '2',
                description: 'MOBILIZATION/DE-MOBILIZATION (Handled by Customer)',
                qty: 0,
                cfm: 0,
                dailyRatePerCfm: 0,
                unitPrice: 0,
                amount: 0,
              },
              {
                id: `l_init_3`,
                productNo: '3',
                description: 'OPERATOR CHARGES',
                qty: 1,
                cfm: 1,
                dailyRatePerCfm: 20000,
                unitPrice: 20000,
                amount: 20000,
                isService: true,
              },
            ]);
          }
        } else {
          setPartsRows(
            initialData.products.map((p, idx) => ({
              id: `init_p_${idx}_${Date.now()}`,
              productNo: p.partNumber || `${idx + 1}`,
              description: p.productName.toUpperCase(),
              qty: p.qty || 1,
              unitPrice: p.unitPrice || 0,
              amount: (p.qty || 1) * (p.unitPrice || 0),
              isService: Boolean(p.isService),
            }))
          );
        }
      }
    }
  }, [initialData]);

  // Fetch sequential next document number when mode/heading changes (for new unsaved docs without manual override)
  useEffect(() => {
    if (!currentInvoiceId && !isCustomDocNumber && !initialData?.existingInvoiceNumber) {
      refreshNextDocNumber(templateMode, docHeading);
    }
  }, [templateMode, docHeading, currentInvoiceId, isCustomDocNumber, initialData?.existingInvoiceNumber]);

  // Load past invoices
  const loadPastInvoices = () => {
    fetchInvoices()
      .then((res) => {
        if (res && res.data) setPastInvoices(res.data);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadPastInvoices();
    fetchSignatureSettings()
      .then((res) => {
        if (res?.data) {
          setSignatureDataUrl(res.data.signature_data_url || null);
          setSignerName(res.data.signer_name || '');
          setSignerTitle(res.data.signer_title || '');
        }
      })
      .catch(() => {});
  }, []);

  // Normalize any uploaded image file to a crisp PNG data URL so both HTML and pdf-lib render it cleanly
  const normalizeSignatureToPng = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Unsupported image format'));
        img.onload = () => {
          const maxW = 600;
          const maxH = 220;
          const scale = Math.min(maxW / img.width, maxH / img.height, 1);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context unavailable'));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });

  const handleSignatureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      alert('Signature image must be smaller than 4MB');
      return;
    }
    setSignatureSaving(true);
    setSignatureStatusMsg(null);
    try {
      const pngDataUrl = await normalizeSignatureToPng(file);
      const res = await updateSignatureSettings({
        signature_data_url: pngDataUrl,
        signer_name: signerName,
        signer_title: signerTitle,
      });
      setSignatureDataUrl(res.data.signature_data_url || pngDataUrl);
      setShowSignature(true);
      setSignatureStatusMsg('Authorised signature saved for all admins & PDFs.');
      setTimeout(() => setSignatureStatusMsg(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Failed to upload signature');
    } finally {
      setSignatureSaving(false);
    }
  };

  const handleSaveSignatureMeta = async () => {
    setSignatureSaving(true);
    setSignatureStatusMsg(null);
    try {
      const res = await updateSignatureSettings({
        signature_data_url: signatureDataUrl,
        signer_name: signerName,
        signer_title: signerTitle,
      });
      setSignerName(res.data.signer_name || '');
      setSignerTitle(res.data.signer_title || '');
      setSignatureStatusMsg('Signatory details updated.');
      setTimeout(() => setSignatureStatusMsg(null), 3500);
    } catch (err: any) {
      alert(err.message || 'Failed to save signatory details');
    } finally {
      setSignatureSaving(false);
    }
  };

  const handleClearSignature = async () => {
    setSignatureSaving(true);
    setSignatureStatusMsg(null);
    try {
      await updateSignatureSettings({
        signature_data_url: null,
        signer_name: '',
        signer_title: '',
      });
      setSignatureDataUrl(null);
      setSignerName('');
      setSignerTitle('');
      setSignatureStatusMsg('Reverted to default signature.');
      setTimeout(() => setSignatureStatusMsg(null), 3500);
    } catch (err: any) {
      alert(err.message || 'Failed to clear signature');
    } finally {
      setSignatureSaving(false);
    }
  };

  // Update line item helper
  const handleUpdateRow = (
    mode: TemplateMode,
    id: string,
    field: keyof QuotationRow,
    value: any
  ) => {
    const updater = (prev: QuotationRow[]) =>
      prev.map((row) => {
        if (row.id === id) {
          const updated = { ...row, [field]: value };
          if (field === 'qty' || field === 'unitPrice') {
            updated.amount = (Number(updated.qty) || 0) * (Number(updated.unitPrice) || 0);
          }
          if (field === 'cfm' || field === 'dailyRatePerCfm') {
            if (updated.cfm && updated.dailyRatePerCfm) {
              updated.unitPrice = updated.cfm * updated.dailyRatePerCfm;
              updated.amount = updated.unitPrice * (updated.qty || 1);
            }
          }
          return updated;
        }
        return row;
      });

    if (mode === 'leasing') {
      setLeasingRows(updater);
    } else {
      setPartsRows(updater);
    }
  };

  const handleAddRow = (mode: TemplateMode) => {
    if (mode === 'leasing') {
      const nextNo = (leasingRows.length + 1).toString();
      setLeasingRows((prev) => [
        ...prev,
        {
          id: `l_${Date.now()}`,
          productNo: nextNo,
          description: '',
          qty: 1,
          cfm: 100,
          dailyRatePerCfm: 1000,
          unitPrice: 100000,
          amount: 100000,
        },
      ]);
    } else {
      const nextNo = (partsRows.length + 1).toString();
      setPartsRows((prev) => [
        ...prev,
        {
          id: `p_${Date.now()}`,
          productNo: nextNo,
          description: '',
          qty: 1,
          unitPrice: 0,
          amount: 0,
        },
      ]);
    }
  };

  const handleRemoveRow = (mode: TemplateMode, id: string) => {
    if (mode === 'leasing') {
      if (leasingRows.length <= 1) return;
      setLeasingRows((prev) => prev.filter((r) => r.id !== id));
    } else {
      if (partsRows.length <= 1) return;
      setPartsRows((prev) => prev.filter((r) => r.id !== id));
    }
  };

  const STANDARD_SERVICING_ITEMS = [
    'SERVICE CHARGE',
    'OUTSTATION (2 ENGINEERS 2 NIGHTS)',
    'LOGISTICS (To & From Office Lumpsum )',
  ] as const;

  const missingServicingItems = STANDARD_SERVICING_ITEMS.filter(
    (label) => !partsRows.some((r) => r.description.trim().toUpperCase() === label.trim().toUpperCase())
  );

  const handleAddServicingItems = () => {
    if (templateMode !== 'parts' || missingServicingItems.length === 0) return;
    setPartsRows((prev) => {
      const baseNo = prev.length;
      const toAdd: QuotationRow[] = missingServicingItems.map((label, idx) => ({
        id: `srv_${Date.now()}_${idx}`,
        productNo: String(baseNo + idx + 1),
        description: label,
        qty: 1,
        unitPrice: 0,
        amount: 0,
        isService: true,
      }));
      return [...prev, ...toAdd];
    });
  };

  // Switch Template Mode
  const handleSwitchTemplate = (mode: TemplateMode) => {
    setTemplateMode(mode);
    setIsCustomDocNumber(false);
    if (!currentInvoiceId) {
      refreshNextDocNumber(mode, docHeading);
    }
    if (mode === 'leasing') {
      setTableScopeTitle('EQUIPMENT LEASING CONTRACT FOR ATLAS COPCO GA37+ AIR COMPRESSOR with Accessories');
      setSalutationOpening(
        'Dear Sir,\nWe appreciate your enquiry, and hereby present our quotation for the Lease of our Atlas Copco GA37+ Air Compressor 254CFM 10bar\nfor use at your Factory, along Redemption way, Trans-Amadi. We look forward to offer the best of our Service.'
      );
    } else {
      setTableScopeTitle('SUPPLY OF SPARES FOR ATLAS COPCO AIR COMPRESSOR');
      setSalutationOpening(
        'Dear Sir,\nSequel to your request by calls for the OVERHAUL of your Atlas Copco GA15FF Air Compressor Spares\nFind below our Invoice, as we look forward to offer the best of our service.'
      );
    }
  };

  // Sync quotation dispatch status back to originating department request
  const syncQuotationStatusToSource = async (
    sourceType: string | undefined,
    sourceRequestId: string | undefined,
    docNumber: string,
    targetStage: 'draft' | 'sent' = 'sent'
  ) => {
    if (!sourceType || !sourceRequestId) return;
    const note =
      targetStage === 'draft'
        ? `Quotation draft ${docNumber} prepared in Quotation Builder.`
        : `Official quotation ${docNumber} generated and dispatched to client.`;
    try {
      switch (sourceType) {
        case 'compressor':
          await updateCompressorRequestStatus(
            sourceRequestId,
            targetStage === 'sent' ? 'quoted' : 'contacted',
            note
          );
          break;
        case 'spare_parts':
          await updateSparePartsRequestStatus(
            sourceRequestId,
            targetStage === 'sent' ? 'quoted' : 'contacted',
            note
          );
          break;
        case 'leasing':
          await updateLeasingRequestStatus(
            sourceRequestId,
            targetStage === 'sent' ? 'quoted' : 'contacted',
            note
          );
          break;
        case 'lubricants':
          await updateLubricantRequestStatus(
            sourceRequestId,
            targetStage === 'sent' ? 'quoted' : 'contacted',
            note
          );
          break;
        case 'order':
          if (targetStage === 'sent') {
            await ordersService.updateStatus(sourceRequestId, {
              status: 'confirmed',
              title: 'Quotation Dispatched & Confirmed',
              description: `Official quotation ${docNumber} dispatched to customer`,
            });
          }
          break;
        case 'enquiry':
          await updateInquiryStatus(
            sourceRequestId,
            targetStage === 'sent' ? 'responded' : 'in_review'
          );
          break;
      }
    } catch (err) {
      console.warn(`[SyncStatus] Failed to update source ${sourceType} (${sourceRequestId}):`, err);
    }
  };

  // Save to backend database
  const handleSaveToDatabase = async (status: 'draft' | 'sent') => {
    if (!companyName.trim()) {
      setSaveErrorMsg('Please enter the customer company name.');
      return;
    }

    setSaving(true);
    setSaveErrorMsg(null);
    setSaveSuccessMsg(null);

    const serviceLineItems: ServiceLineItem[] = activeRows.map((r, idx) => ({
      sn: idx + 1,
      part_number: r.productNo,
      product_name: r.description,
      description: r.description,
      qty: r.qty || 1,
      unit_price: r.unitPrice || 0,
      total: r.amount || 0,
    }));

    const effectiveDocType: 'quotation' | 'invoice' =
      docHeading === 'QUOTATION' ? 'quotation' : 'invoice';

    try {
      const structuredNotes = `[Source: ${initialData?.sourceType || 'direct'}]${
        initialData?.sourceRequestId ? ` [ID: ${initialData.sourceRequestId}]` : ''
      } Scope: ${tableScopeTitle}. Ref: ${yourRef}`;
      const res = await createInvoice({
        invoice_id: currentInvoiceId || undefined,
        doc_type: effectiveDocType,
        template_mode: templateMode,
        invoice_number: documentNo.trim(),
        auto_assign_number: !currentInvoiceId && !isCustomDocNumber,
        allow_auto_bump: true,
        source_type: initialData?.sourceType || null,
        source_id: initialData?.sourceRequestId || null,
        company: companyName.trim(),
        contact_name: attentionName.trim(),
        contact_phone: contactPhone.trim(),
        email: contactEmail.trim(),
        billing_address: `${deliveryAddress}, ${city}, ${state}`.trim(),
        sales_person: `${companyProfile.companyName} Sales/Service (${companyProfile.salesPhone})`,
        client_ref: yourRef.trim(),
        bank_details: bankDetails.trim(),
        amount_in_words: effectiveWords,
        terms: templateMode === 'leasing' ? leasingTermsList.join('\n') : partsTermsList.join('\n'),
        line_items: serviceLineItems,
        discount_pct: 0,
        vat_rate_pct: 7.5,
        delivery_terms: templateMode === 'leasing' ? 'Customer Mobilization' : 'Delivered within 21 days',
        currency: 'NGN',
        notes: structuredNotes,
        status,
        show_signature: showSignature,
      });

      setCurrentInvoiceId(res.data.id);
      setDocumentNo(res.data.invoice_number);

      if (initialData?.sourceRequestId && initialData?.sourceType) {
        await syncQuotationStatusToSource(
          initialData.sourceType,
          initialData.sourceRequestId,
          res.data.invoice_number,
          status
        );
      }

      setSaveSuccessMsg(`Document ${res.data.invoice_number} saved to database as ${status.toUpperCase()}!`);
      loadPastInvoices();
      setTimeout(() => setSaveSuccessMsg(null), 6000);
    } catch (err: any) {
      setSaveErrorMsg(err.message || 'Failed to save document.');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Dispatch quotation directly via Email / WhatsApp / Both and set status to sent
  const handleSendToCustomer = async () => {
    if (!companyName.trim()) {
      setSaveErrorMsg('Please enter the customer company name before dispatching.');
      return;
    }

    setSaving(true);
    setSaveErrorMsg(null);
    setSaveSuccessMsg(null);

    const serviceLineItems: ServiceLineItem[] = activeRows.map((r, idx) => ({
      sn: idx + 1,
      part_number: r.productNo,
      product_name: r.description,
      description: r.description,
      qty: r.qty || 1,
      unit_price: r.unitPrice || 0,
      total: r.amount || 0,
    }));

    const effectiveDocType: 'quotation' | 'invoice' =
      docHeading === 'QUOTATION' ? 'quotation' : 'invoice';

    try {
      const structuredNotes = `[Source: ${initialData?.sourceType || 'direct'}]${
        initialData?.sourceRequestId ? ` [ID: ${initialData.sourceRequestId}]` : ''
      } Scope: ${tableScopeTitle}. Ref: ${yourRef}`;
      const res = await createInvoice({
        invoice_id: currentInvoiceId || undefined,
        doc_type: effectiveDocType,
        template_mode: templateMode,
        invoice_number: documentNo.trim(),
        auto_assign_number: !currentInvoiceId && !isCustomDocNumber,
        allow_auto_bump: true,
        source_type: initialData?.sourceType || null,
        source_id: initialData?.sourceRequestId || null,
        company: companyName.trim(),
        contact_name: attentionName.trim(),
        contact_phone: contactPhone.trim(),
        email: contactEmail.trim(),
        billing_address: `${deliveryAddress}, ${city}, ${state}`.trim(),
        sales_person: `${companyProfile.companyName} Sales/Service (${companyProfile.salesPhone})`,
        client_ref: yourRef.trim(),
        bank_details: bankDetails.trim(),
        amount_in_words: effectiveWords,
        terms: templateMode === 'leasing' ? leasingTermsList.join('\n') : partsTermsList.join('\n'),
        line_items: serviceLineItems,
        discount_pct: 0,
        vat_rate_pct: 7.5,
        delivery_terms: templateMode === 'leasing' ? 'Customer Mobilization' : 'Delivered within 21 days',
        currency: 'NGN',
        notes: structuredNotes,
        status: 'sent',
        show_signature: showSignature,
      });

      setCurrentInvoiceId(res.data.id);
      const assignedDocNo = res.data.invoice_number;
      setDocumentNo(assignedDocNo);

      // Synchronize quotation status back to originating request (compressor, parts, order, etc.)
      if (initialData?.sourceRequestId && initialData?.sourceType) {
        await syncQuotationStatusToSource(
          initialData.sourceType,
          initialData.sourceRequestId,
          assignedDocNo,
          'sent'
        );
      }

      // Construct WhatsApp message
      const linesSummary = activeRows
        .map(
          (r, idx) =>
            `${idx + 1}. *${r.description}* (Qty: ${r.qty || 1}) — ₦${fmtNumber(r.amount)}`
        )
        .join('\n');

      const whatsappText = `*${companyProfile.companyName} - OFFICIAL QUOTATION*
━━━━━━━━━━━━━━━━━━━━━━━━
📄 *Quotation Ref:* ${assignedDocNo}
📅 *Date:* ${docDate}
🏢 *Client:* ${companyName}
👤 *Attention:* ${attentionName}
📍 *Site Location:* ${deliveryAddress}, ${city}, ${state}

*SCOPE:* ${tableScopeTitle}

*LINE ITEMS:*
${linesSummary}

━━━━━━━━━━━━━━━━━━━━━━━━
💰 *Subtotal:* ₦${fmtNumber(subtotal)}
🏛️ *VAT (7.5%):* ₦${fmtNumber(vatAmount)}
💵 *TOTAL AMOUNT:* ₦${fmtNumber(total)}
🗣️ *In Words:* ${effectiveWords}
━━━━━━━━━━━━━━━━━━━━━━━━
*Terms:* 100% Down Payment & Issue of LPO (or Rental upfront).
*Bank:* Sterling Bank Plc | 01433839162 (${companyProfile.companyName})

Our engineering desk is on standby to facilitate mobilization.
📞 Hotline: ${companyProfile.salesPhone} | ${companyProfile.companyEmail}`;

      const cleanPhone = (contactPhone || '').replace(/[^0-9]/g, '');
      const intlPhone = cleanPhone.startsWith('0')
        ? '234' + cleanPhone.slice(1)
        : cleanPhone.startsWith('234')
        ? cleanPhone
        : cleanPhone;

      // PDF URL for this invoice (served from backend)
      const pdfUrl = `${API_BASE_URL}/api/admin/invoices/${res.data.id}/pdf`;

      // Enrich WhatsApp message with PDF download link
      const whatsappTextWithPdf = `${whatsappText}\n\n📄 *Download Official PDF Quotation:*\n${pdfUrl}`;

      if (sendMethod === 'whatsapp' || sendMethod === 'both') {
        const waUrl = `https://wa.me/${intlPhone}?text=${encodeURIComponent(whatsappTextWithPdf)}`;
        window.open(waUrl, '_blank');
      }

      if (sendMethod === 'email' || sendMethod === 'both') {
        // Background email dispatch via backend — sends PDF attachment automatically
        try {
          await sendInvoiceEmail(res.data.id);
          setSaveSuccessMsg(
            `✅ Email dispatched to ${contactEmail} with PDF attached! (Ref: ${res.data.invoice_number})`
          );
        } catch (emailErr: any) {
          // Non-fatal: document was saved, just warn about email
          setSaveErrorMsg(`Document saved but email dispatch failed: ${emailErr.message || 'Unknown error'}`);
        }
      }

      if (!saveErrorMsg) {
        setSaveSuccessMsg(
          `Quotation ${res.data.invoice_number} saved as SENT and dispatched via ${sendMethod.toUpperCase()}!`
        );
      }
      setShowSendModal(false);
      loadPastInvoices();
    } catch (err: any) {
      setSaveErrorMsg(err.message || 'Failed to dispatch quotation.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-16 text-deep-charcoal font-sans">
      {/* Print CSS Rules */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #mandtech-official-sheet, #mandtech-official-sheet * {
            visibility: visible;
          }
          #mandtech-official-sheet {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 24px 30px !important;
            box-shadow: none !important;
            border: none !important;
            background: white !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 mb-4 bg-surface-container-low p-1.5 rounded-xl border border-outline-variant w-fit no-print">
        <button
          className="px-3.5 py-1.5 bg-white text-deep-charcoal font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5 border border-outline-variant"
        >
          <span className="material-symbols-outlined text-base text-primary">edit_document</span>
          <span>Quotation &amp; Invoice Builder</span>
        </button>
        {onNavigate && (
          <>
            <button
              onClick={() => onNavigate('proposals')}
              className="px-3.5 py-1.5 text-secondary hover:text-deep-charcoal font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 hover:bg-white/60"
            >
              <span className="material-symbols-outlined text-base text-emerald-600">send_and_archive</span>
              <span>Sent Proposals &amp; History ({pastInvoices.length})</span>
            </button>
            <button
              onClick={() => onNavigate('customer-dms')}
              className="px-3.5 py-1.5 text-secondary hover:text-deep-charcoal font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 hover:bg-white/60"
            >
              <span className="material-symbols-outlined text-base text-primary">folder_shared</span>
              <span>Customer Folders (DMS)</span>
            </button>
          </>
        )}
      </div>

      {/* Top Action & Mode Bar */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 mb-6 no-print">
        <div>
          <div className="flex items-center gap-3">
            <span className="p-2 bg-primary/10 text-primary rounded-lg">
              <span className="material-symbols-outlined text-2xl">description</span>
            </span>
            <div>
              <h2 className="text-2xl font-black text-deep-charcoal tracking-tight flex items-center gap-2">
                Mandtech Official Contract &amp; Billing Builder
              </h2>
              <p className="text-secondary text-xs mt-0.5">
                Exact replica of Mandtech Services Limited Equipment Leasing &amp; Spare Parts Invoices.
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Template Mode Switcher */}
          <div className="bg-surface-container border border-outline-variant rounded-lg p-1 flex items-center gap-1 text-xs font-bold">
            <button
              onClick={() => handleSwitchTemplate('parts')}
              className={`px-3 py-1.5 rounded transition-all flex items-center gap-1.5 ${
                templateMode === 'parts'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-secondary hover:text-deep-charcoal'
              }`}
            >
              <span className="material-symbols-outlined text-sm">build</span>
              <span>Spares &amp; Overhaul</span>
            </button>
            <button
              onClick={() => handleSwitchTemplate('leasing')}
              className={`px-3 py-1.5 rounded transition-all flex items-center gap-1.5 ${
                templateMode === 'leasing'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-secondary hover:text-deep-charcoal'
              }`}
            >
              <span className="material-symbols-outlined text-sm">car_rental</span>
              <span>Equipment Leasing</span>
            </button>
          </div>

          {/* Heading Toggle: INVOICE vs QUOTATION */}
          <div className="bg-surface-container border border-outline-variant rounded-lg p-1 flex items-center gap-1 text-xs font-bold">
            <button
              onClick={() => setDocHeading('INVOICE')}
              className={`px-3 py-1.5 rounded transition-all ${
                docHeading === 'INVOICE'
                  ? 'bg-black text-white'
                  : 'text-secondary hover:text-deep-charcoal'
              }`}
            >
              INVOICE
            </button>
            <button
              onClick={() => setDocHeading('QUOTATION')}
              className={`px-3 py-1.5 rounded transition-all ${
                docHeading === 'QUOTATION'
                  ? 'bg-black text-white'
                  : 'text-secondary hover:text-deep-charcoal'
              }`}
            >
              QUOTATION
            </button>
          </div>

          {/* Show Signature toggle & quick upload */}
          <div className="flex items-center bg-white border border-outline-variant rounded-lg shadow-xs overflow-hidden">
            <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showSignature}
                onChange={(e) => setShowSignature(e.target.checked)}
                className="accent-primary"
              />
              <span>Signature</span>
            </label>
            <label
              className="px-2.5 py-1.5 bg-gray-50 hover:bg-gray-100 border-l border-outline-variant text-[11px] font-bold text-primary cursor-pointer flex items-center gap-1 transition-colors"
              title="Upload authorised signature image (PNG/JPG)"
            >
              <span className="material-symbols-outlined text-xs">draw</span>
              <span>{signatureSaving ? 'Saving...' : signatureDataUrl ? 'Change' : 'Upload'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleSignatureUpload}
                className="hidden"
                disabled={signatureSaving}
              />
            </label>
          </div>

          {/* Print / PDF Button */}
          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-white border border-outline-variant text-deep-charcoal hover:bg-surface-container font-button text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-sm"
          >
            <span className="material-symbols-outlined text-base">print</span>
            Print / PDF
          </button>

          {/* Save Draft */}
          <button
            onClick={() => handleSaveToDatabase('draft')}
            disabled={saving}
            className="px-4 py-2 bg-white border border-outline-variant text-deep-charcoal hover:bg-surface-container font-button text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-base">save</span>
            {saving ? 'Saving...' : 'Save Draft'}
          </button>

          {/* Send to Customer (Email / WhatsApp) */}
          <button
            onClick={() => setShowSendModal(true)}
            disabled={saving}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-button text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-base">forward_to_inbox</span>
            <span>Send to Customer</span>
          </button>

          {/* Issue Document */}
          <button
            onClick={() => handleSaveToDatabase('sent')}
            disabled={saving}
            className="px-5 py-2 bg-primary text-white hover:bg-black font-button text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-base">send</span>
            {saving ? 'Processing...' : 'Save & Issue Document'}
          </button>
        </div>
      </div>

      {/* Auto-populated from Storefront Banner */}
      {initialData && (
        <div className="mb-4 p-4 bg-primary/10 border-2 border-primary/30 rounded-xl flex items-center justify-between text-xs font-semibold text-deep-charcoal shadow-sm no-print">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary text-xl">auto_awesome</span>
            <span>
              Pre-filled from storefront request <strong>{initialData.yourRef || 'Reference'}</strong> for{' '}
              <strong>{initialData.companyName}</strong>. All customer details and equipment lines have been loaded into the{' '}
              <strong>{templateMode === 'leasing' ? 'Equipment Leasing' : 'Spare Parts'}</strong> format.
            </span>
          </div>
          {onClearInitialData && (
            <button
              onClick={() => {
                if (!currentInvoiceId && initialData?.sourceType && initialData?.sourceRequestId) {
                  releaseQuoteRequest(initialData.sourceType, initialData.sourceRequestId).catch(() => {});
                }
                setCurrentInvoiceId(null);
                setIsCustomDocNumber(false);
                onClearInitialData();
              }}
              className="px-2.5 py-1 bg-white border border-outline-variant hover:border-black rounded text-[11px] text-deep-charcoal font-bold transition-all shadow-2xs"
            >
              {currentInvoiceId ? 'Dismiss' : 'Release Lock & Dismiss'}
            </button>
          )}
        </div>
      )}

      {/* Notifications */}
      {saveSuccessMsg && (
        <div className="mb-4 p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-lg flex items-center justify-between text-xs font-medium no-print">
          <span className="flex items-center gap-2">
            <span className="material-symbols-outlined text-emerald-600">check_circle</span>
            <span>{saveSuccessMsg}</span>
          </span>
          <div className="flex items-center gap-2">
            {onNavigate && (
              <button
                onClick={() => onNavigate('proposals')}
                className="px-2.5 py-1 bg-emerald-600 text-white rounded font-bold hover:bg-black transition-colors"
              >
                View in Sent Proposals →
              </button>
            )}
            <button onClick={() => setSaveSuccessMsg(null)} className="text-emerald-700 hover:text-black">✕</button>
          </div>
        </div>
      )}
      {saveErrorMsg && (
        <div className="mb-4 p-4 bg-rose-50 border border-rose-300 text-rose-900 rounded-lg flex items-center justify-between text-xs font-medium no-print">
          <span className="flex items-center gap-2">
            <span className="material-symbols-outlined text-rose-600">error</span>
            {saveErrorMsg}
          </span>
          <button onClick={() => setSaveErrorMsg(null)} className="text-rose-700 hover:text-black">✕</button>
        </div>
      )}

      {/* Grid: Editor Left (5 cols) & Live Preview Right (7 cols) */}
      <div className="grid grid-cols-12 gap-8 mb-12">
        {/* ================= LEFT: CONTROLS & FORM BUILDER ================= */}
        <section className="col-span-12 lg:col-span-5 space-y-5 no-print">
          {/* Card 0: Company Header & Letterhead Branding */}
          <div className="bg-surface-white border border-outline-variant p-5 rounded-xl shadow-sm relative">
            <div className="absolute top-0 left-0 w-full h-1 bg-emerald-600 rounded-t-xl" />
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-xs font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base text-emerald-600">corporate_fare</span>
                Company Letterhead &amp; Header Info
              </h3>
              <button
                type="button"
                onClick={() => setShowCompanySettings(!showCompanySettings)}
                className="text-[11px] font-bold text-secondary hover:text-deep-charcoal flex items-center gap-1 px-2 py-0.5 rounded hover:bg-surface-container transition-colors"
              >
                <span>{showCompanySettings ? 'Minimize' : 'Edit Header'}</span>
                <span className="material-symbols-outlined text-sm">
                  {showCompanySettings ? 'expand_less' : 'expand_more'}
                </span>
              </button>
            </div>

            {showCompanySettings && (
              <div className="space-y-3 text-xs pt-1 border-t border-outline-variant">
                {/* Logo Editor */}
                <div>
                  <label className="font-bold text-gray-700 block mb-1">INVOICE &amp; QUOTE LOGO</label>
                  <div className="flex items-center gap-3 p-2 bg-surface-container rounded-lg border border-outline-variant">
                    <div className="h-10 px-2 bg-white rounded border border-outline-variant flex items-center justify-center overflow-hidden max-w-[150px]">
                      {companyProfile.logoUrl ? (
                        <img
                          src={companyProfile.logoUrl}
                          alt="Custom Logo"
                          className="h-full w-auto object-contain"
                        />
                      ) : (
                        <MandtechLogo height={28} variant="light" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-1.5 bg-deep-charcoal hover:bg-black text-white rounded text-[11px] font-bold cursor-pointer transition-colors shadow-2xs flex items-center gap-1">
                        <span className="material-symbols-outlined text-sm">upload</span>
                        <span>Upload Logo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                      </label>
                      {companyProfile.logoUrl && (
                        <button
                          type="button"
                          onClick={handleResetLogo}
                          className="px-2.5 py-1.5 border border-outline-variant hover:bg-surface rounded text-[11px] text-secondary font-bold transition-colors"
                        >
                          Reset Default
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Authorised Signature Upload (Saved to Backend for All Admins & PDFs) */}
                <div>
                  <label className="font-bold text-gray-700 block mb-1">
                    AUTHORISED SIGNATURE (ALL ADMINS &amp; PDFs)
                  </label>
                  <div className="p-2.5 bg-surface-container rounded-lg border border-outline-variant space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-36 px-2 bg-white rounded border border-outline-variant flex items-center justify-center overflow-hidden shrink-0">
                        {signatureDataUrl ? (
                          <img
                            src={signatureDataUrl}
                            alt="Authorised Signature"
                            className="max-h-10 max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-[10px] text-gray-400 font-medium">Default SVG Signature</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3 py-1.5 bg-deep-charcoal hover:bg-black text-white rounded text-[11px] font-bold cursor-pointer transition-colors shadow-2xs flex items-center gap-1">
                          <span className="material-symbols-outlined text-sm">draw</span>
                          <span>{signatureSaving ? 'Uploading...' : 'Upload Signature'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleSignatureUpload}
                            className="hidden"
                            disabled={signatureSaving}
                          />
                        </label>
                        {(signatureDataUrl || signerName || signerTitle) && (
                          <button
                            type="button"
                            onClick={handleClearSignature}
                            disabled={signatureSaving}
                            className="px-2.5 py-1.5 border border-outline-variant hover:bg-surface rounded text-[11px] text-secondary font-bold transition-colors disabled:opacity-50"
                          >
                            Reset Default
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={signerName}
                        onChange={(e) => setSignerName(e.target.value)}
                        placeholder="Signatory Name (optional)"
                        className="w-full bg-white border border-outline-variant p-1.5 rounded text-[11px] focus:border-primary outline-none"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={signerTitle}
                          onChange={(e) => setSignerTitle(e.target.value)}
                          placeholder="Designation (optional)"
                          className="w-full bg-white border border-outline-variant p-1.5 rounded text-[11px] focus:border-primary outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleSaveSignatureMeta}
                          disabled={signatureSaving}
                          className="px-2.5 py-1 bg-primary hover:bg-black text-white rounded text-[11px] font-bold shrink-0 disabled:opacity-50"
                        >
                          Save
                        </button>
                      </div>
                    </div>

                    {signatureStatusMsg && (
                      <p className="text-[11px] font-semibold text-emerald-700">{signatureStatusMsg}</p>
                    )}
                  </div>
                </div>

                {/* Company Name */}
                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">COMPANY NAME *</label>
                  <input
                    type="text"
                    value={companyProfile.companyName}
                    onChange={(e) => updateCompanyProfile('companyName', e.target.value)}
                    placeholder="e.g. MANDTECH SERVICES LIMITED"
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-black text-gray-900 uppercase"
                  />
                </div>

                {/* RC & Tagline */}
                <div className="grid grid-cols-12 gap-3">
                  <div className="col-span-5">
                    <label className="font-bold text-gray-700 block mb-0.5">RC NUMBER</label>
                    <input
                      type="text"
                      value={companyProfile.rcNumber}
                      onChange={(e) => updateCompanyProfile('rcNumber', e.target.value)}
                      placeholder="e.g. RC - 9324886"
                      className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-bold"
                    />
                  </div>
                  <div className="col-span-7">
                    <label className="font-bold text-gray-700 block mb-0.5">DISTRIBUTOR TAGLINE</label>
                    <input
                      type="text"
                      value={companyProfile.distributorTagline}
                      onChange={(e) => updateCompanyProfile('distributorTagline', e.target.value)}
                      placeholder="e.g. DISTRIBUTORS OF DENAIR AIR COMPRESSORS IN NIGERIA"
                      className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-bold text-primary"
                    />
                  </div>
                </div>

                {/* Company Address */}
                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">COMPANY / YARD ADDRESS *</label>
                  <input
                    type="text"
                    value={companyProfile.companyAddress}
                    onChange={(e) => updateCompanyProfile('companyAddress', e.target.value)}
                    placeholder="e.g. 54 Old Refinery road, Elelenwo, Port-Harcourt"
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-medium"
                  />
                </div>

                {/* Email & Phone */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-gray-700 block mb-0.5">COMPANY EMAIL *</label>
                    <input
                      type="email"
                      value={companyProfile.companyEmail}
                      onChange={(e) => updateCompanyProfile('companyEmail', e.target.value)}
                      placeholder="e.g. mandtechserviceslimited@gmail.com"
                      className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-mono text-primary font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-0.5">SALES / SERVICE PHONE *</label>
                    <input
                      type="text"
                      value={companyProfile.salesPhone}
                      onChange={(e) => updateCompanyProfile('salesPhone', e.target.value)}
                      placeholder="e.g. 08186538644"
                      className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-mono font-bold"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-between items-center text-[11px] text-secondary">
                  <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                    <span className="material-symbols-outlined text-xs">sync</span>
                    Auto-saved across all invoices &amp; quotes
                  </span>
                  <button
                    type="button"
                    onClick={handleResetCompanyProfile}
                    className="text-rose-600 hover:underline font-bold"
                  >
                    Reset Defaults
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Card 0.5: Authorized Partners & Brand Logos Strip */}
          <div className="bg-surface-white border border-outline-variant p-5 rounded-xl shadow-sm relative">
            <div className="absolute top-0 left-0 w-full h-1 bg-blue-600 rounded-t-xl" />
            <div className="flex justify-between items-center mb-3">
              <div>
                <h3 className="text-xs font-bold text-blue-800 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-blue-600">handshake</span>
                  Partner Brands (Footer Strip)
                </h3>
                <span className="text-[10px] text-secondary font-medium">
                  {partners.filter((p) => p.enabled).length} of {partners.length} active on document
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddPartnerModal(true)}
                  className="px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white rounded text-[11px] font-bold transition-colors flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-xs">add</span>
                  <span>Add Partner</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPartnerSettings(!showPartnerSettings)}
                  className="text-[11px] font-bold text-secondary hover:text-deep-charcoal flex items-center gap-1 px-2 py-0.5 rounded hover:bg-surface-container transition-colors"
                >
                  <span>{showPartnerSettings ? 'Minimize' : 'Manage'}</span>
                  <span className="material-symbols-outlined text-sm">
                    {showPartnerSettings ? 'expand_less' : 'expand_more'}
                  </span>
                </button>
              </div>
            </div>

            {showPartnerSettings && (
              <div className="space-y-2.5 text-xs pt-2 border-t border-outline-variant">
                <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
                  {partners.map((p) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between p-2 rounded-lg border transition-all ${
                        p.enabled
                          ? 'bg-surface-white border-outline-variant'
                          : 'bg-surface-container/60 border-dashed border-outline-variant opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Toggle Checkbox */}
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          onChange={() => togglePartner(p.id)}
                          className="h-4 w-4 accent-primary rounded cursor-pointer shrink-0"
                          title={p.enabled ? 'Click to hide from invoice' : 'Click to show on invoice'}
                        />

                        {/* Visual preview */}
                        <div className="h-7 w-20 px-1 bg-white rounded border border-outline-variant flex items-center justify-center shrink-0 overflow-hidden">
                          {p.type === 'image' && p.logoUrl ? (
                            <img src={p.logoUrl} alt={p.name} className="h-5 w-auto object-contain max-w-full" />
                          ) : p.type === 'badge' ? (
                            <span className="bg-black text-white text-[8px] font-bold px-1 py-0.5 rounded leading-none">
                              {p.name}
                            </span>
                          ) : (
                            <span
                              style={{ color: p.textColor || '#000000' }}
                              className={`text-[10px] truncate ${p.customStyle || 'font-black'}`}
                            >
                              {p.name}
                            </span>
                          )}
                        </div>

                        {/* Name */}
                        <span className="font-bold text-gray-800 text-xs truncate max-w-[120px]">
                          {p.name}
                        </span>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        {/* Image Uploader */}
                        <label
                          className="p-1 text-secondary hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer transition-colors"
                          title="Upload / Change Logo Image"
                        >
                          <span className="material-symbols-outlined text-sm block">image</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handlePartnerImageUpload(p.id, e)}
                            className="hidden"
                          />
                        </label>

                        {/* Remove / Delete */}
                        <button
                          type="button"
                          onClick={() => removePartner(p.id)}
                          className="p-1 text-secondary hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          title="Remove Partner from invoice"
                        >
                          <span className="material-symbols-outlined text-sm block">delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 flex justify-between items-center text-[11px] text-secondary border-t border-outline-variant">
                  <span className="flex items-center gap-1 text-blue-700 font-semibold">
                    <span className="material-symbols-outlined text-xs">sync</span>
                    Appears in invoice &amp; quote footer strip
                  </span>
                  <button
                    type="button"
                    onClick={resetPartners}
                    className="text-rose-600 hover:underline font-bold"
                  >
                    Reset Default Brands
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Card 1: Client / Customer Card */}
          <div className="bg-surface-white border border-outline-variant p-5 rounded-xl shadow-sm relative">
            <div className="absolute top-0 left-0 w-full h-1 bg-primary rounded-t-xl" />
            <h3 className="text-xs font-bold text-primary uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base">business</span>
              Customer &amp; Attention Details
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-0.5">ATTENTION (Person / Title) *</label>
                <input
                  type="text"
                  value={attentionName}
                  onChange={(e) => setAttentionName(e.target.value)}
                  placeholder="e.g. MRS ULOMA DIRIYAI"
                  className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-0.5">COMPANY NAME *</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. OASIS PREFORMS SYNERGY LTD"
                  className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-black text-gray-900"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-0.5">DELIVERY / SITE ADDRESS</label>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="e.g. REDEMPTION DRIVE, (BEHIND COCACOLA)"
                  className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">CITY</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">STATE</label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">CONTACT PHONE</label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">EMAIL ADDRESS</label>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none text-primary font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Document Metadata & Bank Details */}
          <div className="bg-surface-white border border-outline-variant p-5 rounded-xl shadow-sm">
            <h3 className="text-xs font-bold text-primary uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base">receipt_long</span>
              Document Meta &amp; Bank Details
            </h3>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-0.5">
                    <label className="font-bold text-gray-700 flex items-center gap-1.5">
                      <span>DOCUMENT NO.</span>
                      {currentInvoiceId ? (
                        <span className="text-[9px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded uppercase">
                          Saved Draft
                        </span>
                      ) : (
                        <span className="text-[9px] font-bold bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded uppercase">
                          Auto-Seq
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-2">
                      {currentInvoiceId && (
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentInvoiceId(null);
                            setIsCustomDocNumber(false);
                            refreshNextDocNumber(templateMode, docHeading);
                            onClearInitialData?.();
                          }}
                          className="text-[10px] text-secondary hover:text-black font-bold"
                          title="Detach from saved document and start a new sequential number"
                        >
                          New No.
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={fetchingNextNo}
                        onClick={() => {
                          setIsCustomDocNumber(false);
                          refreshNextDocNumber(templateMode, docHeading);
                        }}
                        className="text-[10px] text-primary hover:underline font-bold disabled:opacity-50"
                      >
                        {fetchingNextNo ? 'Loading...' : 'Next Seq'}
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={documentNo}
                    onChange={(e) => {
                      setIsCustomDocNumber(true);
                      setDocumentNo(e.target.value);
                    }}
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs font-mono font-black text-gray-900 focus:border-primary outline-none"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">DATE</label>
                  <input
                    type="text"
                    value={docDate}
                    onChange={(e) => setDocDate(e.target.value)}
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">YOUR REF</label>
                  <input
                    type="text"
                    value={yourRef}
                    onChange={(e) => setYourRef(e.target.value)}
                    placeholder="e.g. Call / RFQ Ref"
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">TAX ID (TIN)</label>
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs font-mono focus:border-primary outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-0.5">OUR BANK DETAILS</label>
                <textarea
                  rows={2}
                  value={bankDetails}
                  onChange={(e) => setBankDetails(e.target.value)}
                  className="w-full bg-surface border border-outline-variant p-2 rounded text-xs font-mono focus:border-primary outline-none resize-none font-medium"
                />
              </div>

              {templateMode === 'leasing' && (
                <div>
                  <label className="font-bold text-gray-700 block mb-0.5">COMMENCEMENT DATE</label>
                  <input
                    type="text"
                    value={commencementDate}
                    onChange={(e) => setCommencementDate(e.target.value)}
                    placeholder="e.g. 7TH September 2026"
                    className="w-full bg-surface border border-outline-variant p-2 rounded text-xs font-bold text-primary focus:border-primary outline-none"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Salutation Letter & Table Scope */}
          <div className="bg-surface-white border border-outline-variant p-5 rounded-xl shadow-sm">
            <h3 className="text-xs font-bold text-primary uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base">edit_note</span>
              Letter Salutation &amp; Table Header Band
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-0.5">SALUTATION OPENING PARAGRAPH</label>
                <textarea
                  rows={3}
                  value={salutationOpening}
                  onChange={(e) => setSalutationOpening(e.target.value)}
                  className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none resize-none leading-relaxed"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-0.5">TABLE SUB-HEADER SCOPE</label>
                <input
                  type="text"
                  value={tableScopeTitle}
                  onChange={(e) => setTableScopeTitle(e.target.value)}
                  className="w-full bg-surface border border-outline-variant p-2 rounded text-xs font-bold text-gray-900 focus:border-primary outline-none"
                />
              </div>
            </div>
          </div>

          {/* Card 4: Products / Requisition Items */}
          <div className="bg-surface-white border border-outline-variant p-5 rounded-xl shadow-sm">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
              <h3 className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base">format_list_numbered</span>
                Line Items ({activeRows.length})
              </h3>
              <div className="flex items-center gap-1.5">
                {templateMode === 'parts' && missingServicingItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAddServicingItems}
                    className="px-2.5 py-1 bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold rounded hover:bg-amber-200 transition-all flex items-center gap-1"
                    title="Append SERVICE CHARGE, OUTSTATION, and LOGISTICS at 0.00 default"
                  >
                    <span className="material-symbols-outlined text-xs">engineering</span>
                    + Servicing Items
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleAddRow(templateMode)}
                  className="px-2.5 py-1 bg-primary text-white text-xs font-bold rounded hover:bg-black transition-all flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-xs">add</span>
                  Add Item
                </button>
              </div>
            </div>

            <div className="space-y-3 text-xs max-h-96 overflow-y-auto pr-1">
              {activeRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="p-3 bg-surface-container-low rounded-lg border border-outline-variant space-y-2 relative"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider bg-black text-white px-2 py-0.5 rounded">
                        #{idx + 1}
                      </span>
                      {row.isService && (
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 rounded">
                          Servicing
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-primary">
                        =N= {fmtNumber(row.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(templateMode, row.id)}
                        className="text-gray-400 hover:text-red-600 transition-colors"
                      >
                        <span className="material-symbols-outlined text-sm">close</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-4">
                      <label className="text-[10px] font-bold text-gray-500 uppercase block mb-0.5">
                        {templateMode === 'leasing' ? 'Product No.' : 'Part Number'}
                      </label>
                      <input
                        type="text"
                        value={row.productNo}
                        onChange={(e) => handleUpdateRow(templateMode, row.id, 'productNo', e.target.value)}
                        className="w-full bg-white border border-outline-variant p-1.5 rounded text-xs font-mono font-bold outline-none"
                      />
                    </div>
                    <div className="col-span-8">
                      <label className="text-[10px] font-bold text-gray-500 uppercase block mb-0.5">
                        Description
                      </label>
                      <input
                        type="text"
                        value={row.description}
                        onChange={(e) => handleUpdateRow(templateMode, row.id, 'description', e.target.value)}
                        className="w-full bg-white border border-outline-variant p-1.5 rounded text-xs font-medium outline-none"
                      />
                    </div>
                  </div>

                  {templateMode === 'leasing' ? (
                    <div className="grid grid-cols-12 gap-2 pt-1 border-t border-outline-variant/60">
                      <div className="col-span-4">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block mb-0.5">CFM</label>
                        <input
                          type="number"
                          value={row.cfm || 0}
                          onChange={(e) => handleUpdateRow(templateMode, row.id, 'cfm', Number(e.target.value))}
                          className="w-full bg-white border border-outline-variant p-1.5 rounded text-xs text-center font-bold outline-none"
                        />
                      </div>
                      <div className="col-span-4">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block mb-0.5">Daily Rate (=N=)</label>
                        <input
                          type="number"
                          value={row.dailyRatePerCfm || 0}
                          onChange={(e) => handleUpdateRow(templateMode, row.id, 'dailyRatePerCfm', Number(e.target.value))}
                          className="w-full bg-white border border-outline-variant p-1.5 rounded text-xs text-right font-mono outline-none"
                        />
                      </div>
                      <div className="col-span-4">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block mb-0.5">Amount (=N=)</label>
                        <input
                          type="number"
                          value={row.amount || 0}
                          onChange={(e) => handleUpdateRow(templateMode, row.id, 'amount', Number(e.target.value))}
                          className="w-full bg-white border border-outline-variant p-1.5 rounded text-xs text-right font-mono font-bold outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-12 gap-2 pt-1 border-t border-outline-variant/60">
                      <div className="col-span-3">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block mb-0.5">Qty</label>
                        <input
                          type="number"
                          min="1"
                          value={row.qty}
                          onChange={(e) => handleUpdateRow(templateMode, row.id, 'qty', Number(e.target.value))}
                          className="w-full bg-white border border-outline-variant p-1.5 rounded text-xs text-center font-bold outline-none"
                        />
                      </div>
                      <div className="col-span-4">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block mb-0.5">Unit Price (=N=)</label>
                        <input
                          type="number"
                          value={row.unitPrice}
                          onChange={(e) => handleUpdateRow(templateMode, row.id, 'unitPrice', Number(e.target.value))}
                          className="w-full bg-white border border-outline-variant p-1.5 rounded text-xs text-right font-mono outline-none"
                        />
                      </div>
                      <div className="col-span-5">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block mb-0.5">Amount (=N=)</label>
                        <input
                          type="number"
                          value={row.amount}
                          onChange={(e) => handleUpdateRow(templateMode, row.id, 'amount', Number(e.target.value))}
                          className="w-full bg-white border border-outline-variant p-1.5 rounded text-xs text-right font-mono font-bold outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {templateMode === 'leasing' && (
              <div className="mt-4 pt-3 border-t border-outline-variant space-y-2">
                <label className="text-[11px] font-bold text-gray-700 block">
                  DISCOUNTED DAILY OFFER VALUE (=N=)
                </label>
                <input
                  type="number"
                  value={discountedDailyOffer}
                  onChange={(e) => setDiscountedDailyOffer(Number(e.target.value))}
                  className="w-full bg-white border border-outline-variant p-2 rounded text-sm font-mono font-black text-primary outline-none"
                />
                <input
                  type="text"
                  value={discountOfferDesc}
                  onChange={(e) => setDiscountOfferDesc(e.target.value)}
                  className="w-full bg-surface border border-outline-variant p-1.5 rounded text-xs text-gray-600 outline-none"
                />
              </div>
            )}
          </div>

          {/* Card 5: Terms & Amount in Words */}
          <div className="bg-surface-white border border-outline-variant p-5 rounded-xl shadow-sm space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base">gavel</span>
                Terms &amp; Custom Words
              </h3>
              <button
                type="button"
                onClick={() => setUseCustomWords(!useCustomWords)}
                className="text-[10px] text-primary hover:underline font-bold"
              >
                {useCustomWords ? 'Use Auto Words' : 'Custom Words'}
              </button>
            </div>

            {useCustomWords && (
              <div>
                <label className="font-bold text-gray-700 block mb-0.5">OVERRIDE AMOUNT IN WORDS</label>
                <input
                  type="text"
                  value={customWords}
                  onChange={(e) => setCustomWords(e.target.value)}
                  placeholder="e.g. One Hundred & Twenty Thousand Naira Only"
                  className="w-full bg-white border border-outline-variant p-2 rounded text-xs font-bold outline-none"
                />
              </div>
            )}

            <div>
              <label className="font-bold text-gray-700 block mb-0.5">
                {templateMode === 'leasing' ? 'LEASING TERMS (11 CLAUSES)' : 'PARTS TERMS & CONDITIONS'}
              </label>
              <textarea
                rows={5}
                value={templateMode === 'leasing' ? leasingTermsList.join('\n') : partsTermsList.join('\n')}
                onChange={(e) => {
                  const lines = e.target.value.split('\n').filter((l) => l.trim().length > 0);
                  if (templateMode === 'leasing') setLeasingTermsList(lines);
                  else setPartsTermsList(lines);
                }}
                className="w-full bg-surface border border-outline-variant p-2 rounded text-[11px] font-mono leading-relaxed outline-none resize-none"
              />
            </div>
          </div>
        </section>

        {/* ================= RIGHT: EXACT 1:1 REPLICA LIVE PREVIEW ================= */}
        <section className="col-span-12 lg:col-span-7 bg-surface-container rounded-xl p-3 lg:p-6 flex justify-center items-start overflow-x-auto">
          {/* Printable Sheet */}
          <div
            id="mandtech-official-sheet"
            className="bg-white w-full max-w-[760px] shadow-2xl border-2 border-black p-6 sm:p-8 font-sans text-black relative"
            style={{ minHeight: '1060px', color: '#000000', fontSize: '11px', lineHeight: 1.35 }}
          >
            {/* Header: Logo & Mandtech Contact Info */}
            <div className="flex justify-between items-start mb-2 group relative">
              <div className="max-w-[55%]">
                {companyProfile.logoUrl ? (
                  <img
                    src={companyProfile.logoUrl}
                    alt={companyProfile.companyName}
                    className="h-10 w-auto object-contain max-w-[280px]"
                  />
                ) : (
                  <MandtechLogo height={38} variant="light" />
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-black tracking-wide">
                  <span>{companyProfile.rcNumber}</span>
                  <span className="text-[#336699] font-bold italic">
                    {companyProfile.distributorTagline.includes('DENAIR') ? (
                      <>
                        {companyProfile.distributorTagline.split('DENAIR')[0]}
                        <strong className="text-[#00A859] font-black not-italic">DENAIR</strong>
                        {companyProfile.distributorTagline.split('DENAIR')[1]}
                      </>
                    ) : (
                      companyProfile.distributorTagline
                    )}
                  </span>
                </div>
              </div>

              <div className="text-right text-[10px] leading-tight max-w-[45%]">
                <p className="font-black text-xs uppercase tracking-tight">{companyProfile.companyName}</p>
                <p className="mt-0.5">{companyProfile.companyAddress}</p>
                <p className="font-mono">{companyProfile.companyEmail}</p>
                <p className="font-bold">Sales/Service: {companyProfile.salesPhone}</p>
              </div>

              {/* Quick edit indicator for admin */}
              <button
                type="button"
                onClick={() => setShowCompanySettings(true)}
                className="absolute -top-1 -right-1 bg-emerald-600 hover:bg-black text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity no-print shadow-md flex items-center justify-center"
                title="Edit Company Header Details"
              >
                <span className="material-symbols-outlined text-xs block">edit</span>
              </button>
            </div>

            {/* Document Title Banner for Leasing Mode */}
            {templateMode === 'leasing' && (
              <div className="w-full text-center py-1.5 bg-black text-white font-black text-xs uppercase tracking-widest border border-black mb-0">
                EQUIPMENT LEASING CONTRACT - {docHeading}
              </div>
            )}

            {/* Attention & Document Meta Box */}
            <div className={`w-full border-2 border-black ${templateMode === 'leasing' ? 'border-t-0' : 'mt-2'} mb-3`}>
              {/* Optional INVOICE box on parts template */}
              {templateMode === 'parts' && (
                <div className="w-full text-center py-1 bg-black text-white font-black text-xs uppercase tracking-widest border-b border-black">
                  {docHeading}
                </div>
              )}

              <div className="grid grid-cols-12">
                {/* Left: Customer Info */}
                <div className="col-span-7 p-2.5 border-r-2 border-black text-[11px] leading-relaxed">
                  <p className="font-black">
                    {templateMode === 'leasing' ? 'ATTENTION:' : 'ATTN:'} {attentionName}
                  </p>
                  <p className="font-black text-xs">{companyName}</p>
                  <p>{deliveryAddress}</p>
                  <p>{city}</p>
                  <p>{state}</p>
                  <p className="font-mono mt-0.5">
                    {contactPhone}{' '}
                    <span className="underline ml-2 text-blue-700">{contactEmail}</span>
                  </p>
                </div>

                {/* Right: Metadata Grid */}
                <div className="col-span-5 text-[10px]">
                  <div className="grid grid-cols-12 border-b border-black">
                    <span className="col-span-5 p-1 font-black bg-gray-100 border-r border-black uppercase">
                      {templateMode === 'leasing' ? 'DOCUMENT NO:' : 'DOC.NO.:'}
                    </span>
                    <span className="col-span-7 p-1 font-mono font-black">{documentNo}</span>
                  </div>
                  <div className="grid grid-cols-12 border-b border-black">
                    <span className="col-span-5 p-1 font-black bg-gray-100 border-r border-black uppercase">DATE:</span>
                    <span className="col-span-7 p-1 font-medium">{docDate}</span>
                  </div>
                  <div className="grid grid-cols-12 border-b border-black">
                    <span className="col-span-5 p-1 font-black bg-gray-100 border-r border-black uppercase">YOUR REF:</span>
                    <span className="col-span-7 p-1 font-medium">{yourRef || '—'}</span>
                  </div>
                  <div className="grid grid-cols-12 border-b border-black">
                    <span className="col-span-5 p-1 font-black bg-gray-100 border-r border-black uppercase">TAX ID:</span>
                    <span className="col-span-7 p-1 font-mono font-medium">{taxId}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-5 p-1 font-black bg-gray-100 border-r border-black uppercase">Bank Details:</span>
                    <span className="col-span-7 p-1 text-[9px] font-bold leading-tight whitespace-pre-line">
                      {bankDetails}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Salutation Opening */}
            <div className="mb-3 text-[11px] leading-relaxed">
              <p className="font-bold">Dear Sir,</p>
              <p className="whitespace-pre-line mt-0.5">{salutationOpening}</p>
            </div>

            {/* Main Table */}
            <div className="w-full border-2 border-black mb-0 overflow-hidden">
              {/* Table Sub-header Band */}
              <div className="bg-gray-100 text-center py-1 font-black text-[10px] uppercase tracking-wide border-b-2 border-black">
                {tableScopeTitle}
              </div>

              {templateMode === 'leasing' ? (
                /* LEASING TABLE */
                <table className="w-full text-left border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-white border-b-2 border-black font-black text-center">
                      <th className="p-1.5 border-r border-black w-20">Product No.</th>
                      <th className="p-1.5 border-r border-black text-left">Description</th>
                      <th className="p-1.5 border-r border-black w-12">CFM</th>
                      <th className="p-1.5 border-r border-black w-20">Daily Rate =N=</th>
                      <th className="p-1.5 border-r border-black w-24">Daily Rate =N=</th>
                      <th className="p-1.5 w-24">Amount =N=</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leasingRows.map((r) => (
                      <tr key={r.id} className="border-b border-black">
                        <td className="p-2 text-center font-bold border-r border-black align-top">
                          {r.productNo}
                        </td>
                        <td className="p-2 border-r border-black font-bold uppercase leading-tight align-top">
                          {r.description}
                        </td>
                        <td className="p-2 text-center font-mono border-r border-black align-top">
                          {r.cfm}
                        </td>
                        <td className="p-2 text-right font-mono border-r border-black align-top">
                          {fmtNumber(r.dailyRatePerCfm)}
                        </td>
                        <td className="p-2 text-right font-mono border-r border-black align-top font-bold">
                          {fmtNumber(r.unitPrice)}
                        </td>
                        <td className="p-2 text-right font-mono font-bold align-top">
                          {fmtNumber(r.amount)}
                        </td>
                      </tr>
                    ))}

                    {/* Subtotal & Signature Block */}
                    <tr className="border-b-2 border-black">
                      <td colSpan={3} rowSpan={4} className="p-2 border-r-2 border-black align-top bg-white">
                        <span className="font-black block uppercase text-[10px]">Authorised Signature:</span>
                        {showSignature && (
                          <div className="pt-1.5 pl-2">
                            {signatureDataUrl ? (
                              <img
                                src={signatureDataUrl}
                                alt="Authorised Signature"
                                className="max-h-10 max-w-[150px] object-contain"
                              />
                            ) : (
                              <svg className="w-32 h-10 text-blue-800" viewBox="0 0 160 50" fill="none">
                                <path
                                  d="M 10 35 C 30 10, 45 40, 60 15 C 75 -5, 90 45, 105 25 C 120 10, 135 30, 150 15"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                />
                                <path
                                  d="M 25 38 C 50 42, 100 45, 145 36"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                />
                              </svg>
                            )}
                            {(signerName || signerTitle) && (
                              <div className="text-[8px] font-bold text-gray-800 mt-0.5 uppercase">
                                {[signerName, signerTitle].filter(Boolean).join(' — ')}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td colSpan={2} className="p-1.5 border-r border-black font-black text-right uppercase text-[9px]">
                        DAILY SUBTOTAL FOR ONE EQUIPMENT
                      </td>
                      <td className="p-1.5 font-mono font-bold text-right text-[10px]">
                        {fmtNumber(subtotal)}
                      </td>
                    </tr>
                    <tr className="border-b border-black">
                      <td colSpan={2} className="p-1.5 border-r border-black font-black text-right uppercase text-[9px]">
                        VAT 7.5%
                      </td>
                      <td className="p-1.5 font-mono font-bold text-right text-[10px]">
                        {fmtNumber(vatAmount)}
                      </td>
                    </tr>
                    <tr className="border-b-2 border-black">
                      <td colSpan={2} className="p-1.5 border-r border-black font-black text-right uppercase text-[9px]">
                        DAILY TOTAL FOR {leasingRows[0]?.cfm || 233} CFM
                      </td>
                      <td className="p-1.5 font-mono font-bold text-right text-[10px]">
                        {fmtNumber(subtotal + vatAmount)}
                      </td>
                    </tr>
                    <tr className="bg-gray-100 font-black">
                      <td colSpan={2} className="p-1.5 border-r border-black text-right uppercase text-[9px]">
                        {discountOfferDesc}
                      </td>
                      <td className="p-1.5 font-mono font-black text-right text-xs">
                        {fmtNumber(discountedDailyOffer)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                /* SPARE PARTS TABLE */
                <table className="w-full text-left border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-white border-b-2 border-black font-black text-center">
                      <th className="p-1.5 border-r border-black w-28 text-left">Product No.</th>
                      <th className="p-1.5 border-r border-black text-left">Description</th>
                      <th className="p-1.5 border-r border-black w-10">Qty</th>
                      <th className="p-1.5 border-r border-black w-24 text-right">Unit Price =N=</th>
                      <th className="p-1.5 w-24 text-right">Amount =N=</th>
                    </tr>
                  </thead>
                  <tbody>
                    {partsRows.map((r) => (
                      <tr key={r.id} className="border-b border-black">
                        <td className="p-1 border-r border-black font-mono font-bold">
                          {r.productNo}
                        </td>
                        <td className="p-1 border-r border-black font-bold uppercase">
                          {r.description}
                        </td>
                        <td className="p-1 border-r border-black text-center font-bold">
                          {r.qty}
                        </td>
                        <td className="p-1 border-r border-black text-right font-mono">
                          {fmtNumber(r.unitPrice)}
                        </td>
                        <td className="p-1 text-right font-mono font-bold">
                          {fmtNumber(r.amount)}
                        </td>
                      </tr>
                    ))}

                    {/* Subtotal & Signature Block */}
                    <tr className="border-b border-black">
                      <td colSpan={2} rowSpan={3} className="p-2 border-r-2 border-black align-top bg-white">
                        <span className="font-black block uppercase text-[10px]">Authorised Signature:</span>
                        {showSignature && (
                          <div className="pt-1.5 pl-2">
                            {signatureDataUrl ? (
                              <img
                                src={signatureDataUrl}
                                alt="Authorised Signature"
                                className="max-h-10 max-w-[150px] object-contain"
                              />
                            ) : (
                              <svg className="w-32 h-10 text-blue-800" viewBox="0 0 160 50" fill="none">
                                <path
                                  d="M 10 35 C 30 10, 45 40, 60 15 C 75 -5, 90 45, 105 25 C 120 10, 135 30, 150 15"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                />
                                <path
                                  d="M 25 38 C 50 42, 100 45, 145 36"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                />
                              </svg>
                            )}
                            {(signerName || signerTitle) && (
                              <div className="text-[8px] font-bold text-gray-800 mt-0.5 uppercase">
                                {[signerName, signerTitle].filter(Boolean).join(' — ')}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td colSpan={2} className="p-1.5 border-r border-black font-black text-right uppercase text-[10px]">
                        SUBTOTAL
                      </td>
                      <td className="p-1.5 font-mono font-bold text-right text-[11px]">
                        {fmtNumber(subtotal)}
                      </td>
                    </tr>
                    <tr className="border-b border-black">
                      <td colSpan={2} className="p-1.5 border-r border-black font-black text-right uppercase text-[10px]">
                        VAT (7.5%)
                      </td>
                      <td className="p-1.5 font-mono font-bold text-right text-[11px]">
                        {fmtNumber(vatAmount)}
                      </td>
                    </tr>
                    <tr className="bg-gray-100 font-black">
                      <td colSpan={2} className="p-1.5 border-r border-black text-right uppercase text-[10px]">
                        TOTAL
                      </td>
                      <td className="p-1.5 font-mono font-black text-right text-xs">
                        {fmtNumber(subtotal + vatAmount)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>

            {/* Amount in words banner */}
            <div className="border-2 border-t-0 border-black p-1.5 text-center font-bold text-[10px] bg-white">
              {effectiveWords}
            </div>

            {/* Terms and Conditions Section */}
            {templateMode === 'leasing' ? (
              /* 11 LEASING TERMS */
              <div className="border-2 border-t-0 border-black p-2 text-[8.5px] leading-snug">
                <div className="flex justify-between items-center mb-1 font-black uppercase text-[9px] border-b border-black pb-0.5">
                  <span>TERMS &amp; CONDITIONS:</span>
                  <span>COMMENCEMENT DATE: {commencementDate}</span>
                </div>
                <ol className="list-decimal pl-3 space-y-0.5">
                  {leasingTermsList.slice(0, 10).map((term, idx) => (
                    <li key={idx} className="pl-0.5">
                      {term}
                    </li>
                  ))}
                </ol>
                {/* Yellow Highlighted Clause 11 */}
                <div className="mt-1 p-1 bg-[#FFFF00] font-bold text-black border border-black/40 text-[8.5px]">
                  11. {leasingTermsList[10] || LEASING_TERMS[10]}
                </div>
              </div>
            ) : (
              /* PARTS TERMS */
              <div className="border-2 border-t-0 border-black p-2 text-[9px] leading-normal font-bold space-y-0.5 bg-white">
                {partsTermsList.map((term, idx) => {
                  const isNote = term.startsWith('NOTE:');
                  return (
                    <p key={idx} className={isNote ? 'bg-[#FFFF00] p-0.5 border border-black/40 inline-block font-black mt-0.5' : ''}>
                      {term}
                    </p>
                  );
                })}
              </div>
            )}

            {/* Bottom Authorized Brand Logos Strip */}
            <BrandLogosFooter
              partners={partners}
              onOpenPartnerSettings={() => setShowPartnerSettings(true)}
            />
          </div>
        </section>
      </div>

      {/* ================= PAST LEDGER ================= */}
      <section className="bg-surface-white border border-outline-variant rounded-xl p-6 shadow-sm no-print">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="text-lg font-black text-deep-charcoal">
              Registered Documents &amp; Invoices
            </h3>
            <p className="text-secondary text-xs mt-0.5">
              History of generated equipment leases and parts overhaul documents.
            </p>
          </div>
          <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
            {pastInvoices.length} Registered
          </span>
        </div>

        {pastInvoices.length === 0 ? (
          <div className="text-center py-8 text-secondary text-xs">
            No registered documents yet. Use the builder above to save your first document.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-outline-variant text-[10px] font-bold text-secondary uppercase tracking-wider">
                  <th className="pb-3">Doc No.</th>
                  <th className="pb-3">Company</th>
                  <th className="pb-3">Contact</th>
                  <th className="pb-3">Subtotal</th>
                  <th className="pb-3">Total Amount</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {pastInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="py-3 font-mono font-bold text-primary">
                      {inv.invoice_number}
                    </td>
                    <td className="py-3 font-bold text-gray-900">
                      {inv.company}
                    </td>
                    <td className="py-3 text-secondary">
                      {inv.contact_name}
                    </td>
                    <td className="py-3 font-mono">{fmtNumber(inv.subtotal)}</td>
                    <td className="py-3 font-mono font-bold text-gray-900">{fmtNumber(inv.total)}</td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-primary/15 text-primary border border-primary/30">
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <select
                        value={inv.status}
                        onChange={async (e) => {
                          try {
                            await updateInvoiceStatus(inv.id, e.target.value);
                            loadPastInvoices();
                          } catch (err: any) {
                            alert(err.message || 'Failed to update status');
                          }
                        }}
                        className="text-xs bg-surface-container border border-outline-variant rounded px-2 py-1 font-medium outline-none"
                      >
                        <option value="draft">Draft</option>
                        <option value="sent">Sent</option>
                        <option value="paid">Paid</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Send to Customer Modal */}
      {showSendModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in no-print"
          onClick={() => setShowSendModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-outline-variant"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-600 text-2xl">
                  forward_to_inbox
                </span>
                <h3 className="text-base font-black text-deep-charcoal">
                  Send Quotation to Client
                </h3>
              </div>
              <button
                onClick={() => setShowSendModal(false)}
                className="w-7 h-7 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-secondary mb-4 leading-relaxed">
              Dispatch quotation <strong>{documentNo}</strong> to <strong>{companyName}</strong>. This document will be saved in the database with status <strong>SENT</strong>.
            </p>

            {/* Recipient Details */}
            <div className="bg-surface-container-low p-3.5 rounded-xl border border-outline-variant mb-4 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-secondary font-medium">Customer:</span>
                <span className="font-bold text-deep-charcoal">{attentionName} ({companyName})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary font-medium">Email:</span>
                <span className="font-mono text-primary font-bold">{contactEmail || 'Not specified'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary font-medium">WhatsApp:</span>
                <span className="font-mono text-emerald-700 font-bold">{contactPhone || 'Not specified'}</span>
              </div>
              <div className="flex justify-between border-t border-outline-variant/60 pt-1 mt-1 font-bold">
                <span className="text-secondary">Total Payable:</span>
                <span className="font-mono text-deep-charcoal">₦{fmtNumber(total)}</span>
              </div>
            </div>

            {/* Dispatch Method Radios */}
            <div className="space-y-2 mb-6">
              <label className="text-xs font-bold text-deep-charcoal block mb-1">
                Select Dispatch Method:
              </label>

              {/* WhatsApp */}
              <div
                onClick={() => setSendMethod('whatsapp')}
                className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center gap-3 ${
                  sendMethod === 'whatsapp'
                    ? 'border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                    : 'border-outline-variant hover:bg-surface-container-low'
                }`}
              >
                <input
                  type="radio"
                  name="dispatch_mode"
                  checked={sendMethod === 'whatsapp'}
                  onChange={() => setSendMethod('whatsapp')}
                  className="accent-emerald-600"
                />
                <div className="flex-1">
                  <span className="font-bold text-xs text-emerald-900 block">💬 WhatsApp Dispatch</span>
                  <span className="text-[11px] text-emerald-700">Opens WhatsApp Web/App with full quotation line items &amp; totals.</span>
                </div>
              </div>

              {/* Email */}
              <div
                onClick={() => setSendMethod('email')}
                className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center gap-3 ${
                  sendMethod === 'email'
                    ? 'border-blue-500 bg-blue-50/50 ring-2 ring-blue-500/20'
                    : 'border-outline-variant hover:bg-surface-container-low'
                }`}
              >
                <input
                  type="radio"
                  name="dispatch_mode"
                  checked={sendMethod === 'email'}
                  onChange={() => setSendMethod('email')}
                  className="accent-blue-600"
                />
                <div className="flex-1">
                  <span className="font-bold text-xs text-blue-900 block">✉️ Email Dispatch</span>
                  <span className="text-[11px] text-blue-700">Prepares official corporate email with quotation breakdown.</span>
                </div>
              </div>

              {/* Both */}
              <div
                onClick={() => setSendMethod('both')}
                className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center gap-3 ${
                  sendMethod === 'both'
                    ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
                    : 'border-outline-variant hover:bg-surface-container-low'
                }`}
              >
                <input
                  type="radio"
                  name="dispatch_mode"
                  checked={sendMethod === 'both'}
                  onChange={() => setSendMethod('both')}
                  className="accent-primary"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-deep-charcoal">
                    <span>🚀 Both (Email &amp; WhatsApp)</span>
                    <span className="text-[9px] bg-primary text-white font-black px-1.5 py-0.2 rounded uppercase">
                      Recommended
                    </span>
                  </div>
                  <span className="text-[11px] text-secondary">Prepares email and launches WhatsApp dispatch simultaneously.</span>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowSendModal(false)}
                className="px-4 py-2 border border-outline-variant hover:bg-surface-container text-deep-charcoal font-semibold text-xs rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendToCustomer}
                disabled={saving}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-button font-bold text-xs rounded-lg transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-base">send</span>
                <span>{saving ? 'Dispatching...' : 'Dispatch & Mark as SENT'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Partner Modal */}
      {showAddPartnerModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in no-print"
          onClick={() => setShowAddPartnerModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-outline-variant"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-blue-600 text-2xl">
                  add_business
                </span>
                <h3 className="text-base font-black text-deep-charcoal">
                  Add Brand Partner to Letterhead
                </h3>
              </div>
              <button
                onClick={() => setShowAddPartnerModal(false)}
                className="w-7 h-7 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddCustomPartner} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">PARTNER BRAND NAME *</label>
                <input
                  type="text"
                  required
                  value={newPartnerName}
                  onChange={(e) => setNewPartnerName(e.target.value)}
                  placeholder="e.g. SOLLANT, COMPAIR, ELGi"
                  className="w-full bg-surface border border-outline-variant p-2 rounded text-xs focus:border-primary outline-none font-bold text-gray-900 uppercase"
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">DISPLAY STYLE</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewPartnerType('styled-text')}
                    className={`p-2 border rounded-lg text-center font-bold text-[11px] transition-all ${
                      newPartnerType === 'styled-text'
                        ? 'border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20'
                        : 'border-outline-variant text-secondary hover:bg-surface'
                    }`}
                  >
                    Styled Text
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewPartnerType('image')}
                    className={`p-2 border rounded-lg text-center font-bold text-[11px] transition-all ${
                      newPartnerType === 'image'
                        ? 'border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20'
                        : 'border-outline-variant text-secondary hover:bg-surface'
                    }`}
                  >
                    Logo Image
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewPartnerType('badge')}
                    className={`p-2 border rounded-lg text-center font-bold text-[11px] transition-all ${
                      newPartnerType === 'badge'
                        ? 'border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20'
                        : 'border-outline-variant text-secondary hover:bg-surface'
                    }`}
                  >
                    Black Badge
                  </button>
                </div>
              </div>

              {newPartnerType === 'styled-text' && (
                <div>
                  <label className="font-bold text-gray-700 block mb-1">BRAND COLOR</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={newPartnerTextColor}
                      onChange={(e) => setNewPartnerTextColor(e.target.value)}
                      className="h-9 w-12 rounded cursor-pointer border border-outline-variant"
                    />
                    <input
                      type="text"
                      value={newPartnerTextColor}
                      onChange={(e) => setNewPartnerTextColor(e.target.value)}
                      placeholder="#D92D20"
                      className="flex-1 bg-surface border border-outline-variant p-2 rounded text-xs font-mono uppercase"
                    />
                  </div>
                  <div className="mt-2 p-2 bg-surface-container rounded border border-outline-variant flex items-center justify-center">
                    <span style={{ color: newPartnerTextColor }} className="font-black text-xs italic tracking-tight">
                      {newPartnerName || 'Brand Preview'}
                    </span>
                  </div>
                </div>
              )}

              {newPartnerType === 'image' && (
                <div>
                  <label className="font-bold text-gray-700 block mb-1">LOGO IMAGE FILE OR URL</label>
                  <div className="space-y-2">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setNewPartnerLogoUrl(reader.result);
                            }
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                      className="w-full text-xs text-secondary file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                    />
                    <div className="flex items-center gap-2">
                      <span className="text-secondary text-[11px]">or image URL:</span>
                      <input
                        type="text"
                        value={newPartnerLogoUrl}
                        onChange={(e) => setNewPartnerLogoUrl(e.target.value)}
                        placeholder="https://..."
                        className="flex-1 bg-surface border border-outline-variant p-1.5 rounded text-xs"
                      />
                    </div>
                  </div>
                  {newPartnerLogoUrl && (
                    <div className="mt-2 p-2 bg-surface-container rounded border border-outline-variant flex items-center justify-center h-12">
                      <img src={newPartnerLogoUrl} alt="Preview" className="h-8 max-w-full object-contain" />
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-outline-variant flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddPartnerModal(false)}
                  className="px-4 py-2 border border-outline-variant hover:bg-surface-container text-deep-charcoal font-semibold rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-all shadow-sm"
                >
                  Add Partner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
