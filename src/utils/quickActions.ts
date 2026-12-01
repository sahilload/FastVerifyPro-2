import { FiReportData } from '../types/fiReport';

export type QuickActionId =
  | 'residence_address_match'
  | 'neighbourhood_positive'
  | 'nameplate_seen'
  | 'statement_tallied'
  | 'all_positive';

export interface QuickActionDefinition {
  id: QuickActionId;
  label: string;
  description: string;
}

export const QUICK_ACTIONS: QuickActionDefinition[] = [
  {
    id: 'residence_address_match',
    label: 'Residence Address Match',
    description: 'Sets Residence Address Tallied to Yes',
  },
  {
    id: 'neighbourhood_positive',
    label: 'Neighbourhood Verification Positive',
    description: 'Marks Neighbour 1 & Neighbour 2 checks as Confirmed',
  },
  {
    id: 'nameplate_seen',
    label: 'Name Plate Seen',
    description: 'Marks entrance Name Plate Seen as Yes',
  },
  {
    id: 'statement_tallied',
    label: 'Bank Statement Tallied',
    description: 'Marks Bank Statement Tallied as Yes',
  },
  {
    id: 'all_positive',
    label: 'All Statuses Positive',
    description: 'Sets Residence, Business, and Overall FI status to POSITIVE',
  },
];

export function isQuickActionActive(report: FiReportData, id: QuickActionId): boolean {
  switch (id) {
    case 'residence_address_match':
      return report.residence.addressTallied === 'Yes';
    case 'neighbourhood_positive':
      return (
        report.residence.neighbour1Confirmation === 'Confirmed' &&
        report.residence.neighbour2Confirmation === 'Confirmed'
      );
    case 'nameplate_seen':
      return report.residence.namePlateSeen === 'Yes';
    case 'statement_tallied':
      return report.bankItr.statementTallied === 'Yes';
    case 'all_positive':
      return (
        report.residence.status === 'POSITIVE' &&
        report.business.supervisorStatus === 'POSITIVE' &&
        report.bankItr.overallStatus === 'POSITIVE'
      );
  }
}

export function toggleQuickAction(report: FiReportData, id: QuickActionId): FiReportData {
  const active = isQuickActionActive(report, id);

  switch (id) {
    case 'residence_address_match':
      return {
        ...report,
        residence: {
          ...report.residence,
          addressTallied: active ? '' : 'Yes',
        },
      };
    case 'neighbourhood_positive':
      return {
        ...report,
        residence: {
          ...report.residence,
          neighbour1Confirmation: active ? '' : 'Confirmed',
          neighbour2Confirmation: active ? '' : 'Confirmed',
        },
      };
    case 'nameplate_seen':
      return {
        ...report,
        residence: {
          ...report.residence,
          namePlateSeen: active ? '' : 'Yes',
        },
      };
    case 'statement_tallied':
      return {
        ...report,
        bankItr: {
          ...report.bankItr,
          statementTallied: active ? '' : 'Yes',
        },
      };
    case 'all_positive':
      return {
        ...report,
        residence: {
          ...report.residence,
          status: active ? '' : 'POSITIVE',
        },
        business: {
          ...report.business,
          supervisorStatus: active ? '' : 'POSITIVE',
        },
        bankItr: {
          ...report.bankItr,
          overallStatus: active ? '' : 'POSITIVE',
        },
      };
  }
}

export function countActiveQuickActions(report: FiReportData): number {
  return QUICK_ACTIONS.reduce(
    (count, action) => count + (isQuickActionActive(report, action.id) ? 1 : 0),
    0,
  );
}
