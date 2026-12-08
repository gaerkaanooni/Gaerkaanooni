import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma = globalForPrisma.prisma ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export {
  CaseRepository,
  getMatterProgressByTrackingCode,
  matterProgressStatus,
  type CreateSubmissionInput,
  type MatterProgress,
  type MatterProgressStatus,
} from './repositories/case'
export {
  createReferral,
  listReferrals,
  updateReferralStatus,
  type ReferralRow,
  type CreateReferralInput,
} from './repositories/referrals'
export {
  createDocument,
  listDocuments,
  getDocument,
  deleteDocument,
  type CaseDocumentRow,
  type CreateDocumentInput,
} from './repositories/documents'
export {
  MAX_PUBLIC_SUMMARY,
  MAX_PUBLIC_TITLE,
  MIN_GOAL_PAISE,
  publishCampaign,
  screenCase,
  summarizeText,
  submitCampaign,
  type Affects,
  type PublishCampaignInput,
  type ScreenCaseInput,
  type SubmitCampaignInput,
} from './services/case-flows'
export {
  backCase,
  captureContribution,
  finalizeFundedCampaign,
  followCase,
  markExpired,
  refundContribution,
  refundExpiredCampaign,
  markRefundFailed,
  type BackCaseInput,
  type CaptureContributionInput,
} from './services/contributions'
export {
  dispatchUrgentCase,
  publishResponsePage,
  submitUrgent,
  verifyUrgentSubmission,
  type SubmitUrgentInput,
  type VerifyUrgentInput,
} from './services/response-track'
export { getResponseFundBalance, seedResponseFund } from './services/finance'
export { postCaseUpdate, type PostCaseUpdateInput } from './services/updates'
export { getPublicCampaign, listPublicCampaigns, type PublicCampaign, type PublicCaseUpdate } from './services/queries'
export {
  getBackerDocket,
  type BackerDocket,
  type BackerPledge,
  type FollowedCase,
} from './services/backer-docket'
export {
  generateReferralTrackingCode,
  normalizeReferralTrackingCode,
  getByTrackingCode,
} from './repositories/referrals'
export {
  getCaseList,
  getFinancialSummary,
  getVolunteerDirectory,
  type CaseListRow,
  type FinancialSummary,
  type VolunteerRow,
} from './services/dashboard'
export {
  MIN_STAFF_PASSWORD_LENGTH,
  assertAcceptableNewPassword,
  changePassword,
  recordPasswordChange,
  registerUser,
  setRole,
  verifyCredentials,
  type RegisterUserInput,
} from './services/auth'
export { getAnalytics, type Analytics, type CategoryCount, type WeeklyContribution } from './services/analytics'
export {
  submitLawyerApplication,
  listLawyerApplications,
  getLawyerApplicationByEmail,
  decideLawyerApplication,
  getVolunteerForEmail,
  getEngagementBoard,
  requestCaseForVolunteer,
  withdrawAssignmentRequest,
  listAssignmentRequests,
  decideAssignmentRequest,
  releaseAssignment,
  logVolunteerHours,
  updateVolunteerPreferences,
  type SubmitLawyerApplicationInput,
  type LawyerApplicationListRow,
  type DecideLawyerApplicationInput,
  type VolunteerProfile,
  type OpenCaseRow,
  type MyAssignmentRow,
  type PendingRequestRow,
  type EngagementBoard,
  type AssignmentRequestListRow,
} from './services/volunteers'
export {
  assignCounsel,
  markFiled,
  markInProgress,
  markResolved,
  recordDisbursement,
  type RecordDisbursementInput,
  type DisbursementCategoryName,
} from './services/case-progress'
export { getCaseLedger, getCourtTrail, type CaseLedger, type CourtTrail } from './services/case-ledger'
export { stubRefundGateway, type RefundGateway } from './services/gateway'
export { runDeadlineSettlement, type SettlementSummary } from './services/settlement'
