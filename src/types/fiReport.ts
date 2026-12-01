export type CustomFormatKind = 'docx' | 'text';

export interface CustomFormatTemplate {
  id: string;
  name: string;
  kind: CustomFormatKind;
  fileName?: string;
  /** Base64 content for uploaded .docx templates */
  docxBase64?: string;
  /** Raw template text containing {placeholder} tags for custom text formats */
  textTemplate?: string;
  /** Exact normalized {placeholder} names parsed from the user's uploaded/pasted format */
  placeholders: string[];
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
}

export type AttachmentCategory =
  | 'ID_DOCUMENT'
  | 'RESIDENCE_PHOTO'
  | 'BUSINESS_PHOTO'
  | 'UTILITY_BILL'
  | 'BANK_ITR_DOC'
  | 'OTHER';

export interface GeoMetadata {
  latitude: number;
  longitude: number;
  address: string;
  capturedAt: string;
}

export interface UploadedAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  category: AttachmentCategory;
  aiSummary?: string;
  geo?: GeoMetadata;
  addedAt: string;
}

export interface ItrRecord {
  assessmentYear: string;
  filingDate: string;
  totalIncome: string;
}

export interface GeneralDetails {
  applicantName: string;
  fatherOrHusbandName: string;
  gender: 'Male' | 'Female' | 'Other' | '';
  residentStatus: 'Resident Indian' | 'NRI' | '';
  panNo: string;
  aadhaarLast4: string;
  dob: string;
  qualification: string;
  maritalStatus: 'Single' | 'Married' | 'Divorced' | 'Widowed' | '';
  spouseWorking: 'Yes' | 'No' | 'NA' | '';
  employmentType: 'Salaried' | 'Business' | 'Self-Employed Professional' | '';
}

export interface ResidenceVerification {
  addressTallied: 'Yes' | 'No' | '';
  fullAddress: string;
  landmark: string;
  stayingSinceYears: string;
  namePlateSeen: 'Yes' | 'No' | '';
  natureOfResidence: 'Owned' | 'Rented' | 'Family' | 'PG' | 'Company Provided' | '';
  monthlyRent: string;
  typeOfResidence: 'Flat' | 'Independent House' | 'Row House' | 'Builder Floor' | 'Chawl' | '';
  personContacted: string;
  personRelation: string;
  localityType: 'Posh' | 'Middle Class' | 'Lower Middle' | 'Commercial' | 'Rural' | '';
  livingStandard: 'High' | 'Satisfactory' | 'Average' | 'Poor' | '';
  assetsSeen: string[];
  vehicleDetails: string;
  totalFamilyMembers: string;
  earningMembers: string;
  neighbour1Name: string;
  neighbour1Confirmation: 'Confirmed' | 'Not Confirmed' | 'Refused' | '';
  neighbour2Name: string;
  neighbour2Confirmation: 'Confirmed' | 'Not Confirmed' | 'Refused' | '';
  verifierRemarks: string;
  supervisorName: string;
  status: 'POSITIVE' | 'NEGATIVE' | 'REFER' | '';
}

export interface BusinessVerification {
  firmName: string;
  businessAddress: string;
  ownership: 'Owned' | 'Rented' | 'Leased' | 'Shared' | '';
  businessRent: string;
  yearsInBusiness: string;
  employeesCount: string;
  natureOfBusiness: string;
  businessRemarks: string;
  supervisorStatus: 'POSITIVE' | 'NEGATIVE' | 'REFER' | '';
}

export interface BankItrVerification {
  bankName: string;
  accountNo: string;
  statementTallied: 'Yes' | 'No' | '';
  itrRecords: [ItrRecord, ItrRecord, ItrRecord];
  overallStatus: 'POSITIVE' | 'NEGATIVE' | 'REFER' | '';
}

export interface FiReportData {
  caseReferenceNo: string;
  visitDate: string;
  verifierName: string;
  general: GeneralDetails;
  residence: ResidenceVerification;
  business: BusinessVerification;
  bankItr: BankItrVerification;
  /** Values for user-defined custom placeholders not in the standard FI schema */
  customFields: Record<string, string>;
}

export type FormSectionKey = 'general' | 'residence' | 'business' | 'bankItr';

export interface FieldValidationError {
  section: FormSectionKey;
  field: string;
  label: string;
  message: string;
}

export interface DraftRecord {
  id: string;
  title: string;
  customFormatId: string | null;
  rawNotes: string;
  report: FiReportData;
  attachments: UploadedAttachment[];
  updatedAt: string;
  syncStatus: 'saved-offline' | 'synced';
}

export interface AppSettings {
  defaultVerifierName: string;
  defaultSupervisorName: string;
  agencyName: string;
  branchCity: string;
  autoUppercaseRemarks: boolean;
}
