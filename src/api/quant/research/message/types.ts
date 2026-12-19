export interface Option {
  value: string;
  label: string;
}

export interface MessageDictionary {
  msgTypes: Option[];
  subTypes: Option[];
  regions: Option[];
  events: Option[];
  statuses: Option[];
}

export interface MessageQuery {
  pageNum: number;
  pageSize: number;
  management: boolean;
  keyword?: string;
  msgCode?: string;
  msgType?: string;
  subType?: string;
  regionScope?: string;
  eventType?: string;
  sourceId?: string;
  status?: string;
  from?: string;
  to?: string;
}

export interface MessageBody {
  content?: string | null;
  background?: string | null;
  influence?: string | null;
  communityDiscussion?: string | null;
}

export interface MessageDraft extends MessageBody {
  expectedVersion?: string;
  msgType: string;
  subType?: string | null;
  title: string;
  summary?: string | null;
  regionScope: string;
  countryCode?: string | null;
  adminRegionCode?: string | null;
  localityName?: string | null;
  eventType?: string | null;
  msgTime: string;
  availableAt: string;
  displayTimezone: string;
  beneficiarySummary?: string | null;
  loserSummary?: string | null;
  refUrl?: string | null;
  primaryOssId?: string | null;
  authenticityScore?: string | null;
  authenticityBasis?: string | null;
  authenticityMethod?: string | null;
}

export type MessageMetadata = Omit<MessageDraft, keyof MessageBody | 'expectedVersion' | 'authenticityScore'> & {
  msgCode: string;
  sourceId?: string | null;
  originType: string;
  authorizationStatus?: string;
  validationState?: string;
  qualityStatus?: string;
  authenticityScore?: number | string | null;
  authenticityReviewerId?: string | null;
  authenticityReviewedAt?: string | null;
};

export interface MessageReceipt {
  id: string;
  rowVersion: string;
  contentVersion: number;
  publishedVersionNo?: number | null;
}

export interface MessageRow extends Omit<MessageReceipt, 'rowVersion'> {
  rowVersion?: string | null;
  msgCode: string;
  msgType: string;
  subType?: string | null;
  title: string;
  summary?: string | null;
  regionScope: string;
  eventType?: string | null;
  msgTime: string;
  displayTimezone: string;
  sourceId?: string | null;
  originType: string;
  status: string;
  publiclyVisible: boolean;
  editable: boolean;
}

export interface MessageReference {
  kind: string;
  title?: string;
  refUrl?: string;
}

export interface MessageDetailVO extends Omit<MessageReceipt, 'rowVersion'> {
  rowVersion?: string | null;
  editable?: boolean;
  status: string;
  metadata: MessageMetadata;
  detail: MessageBody;
  references: MessageReference[];
  fileUrl?: string | null;
  contentHash?: string | null;
  publishedAt?: string | null;
  publishReason?: string | null;
  withdrawReason?: string | null;
  /** 当前评分（主表实时值，不进不可变发布版本） */
  authenticityScore?: string | number | null;
  authenticityBasis?: string | null;
  authenticityMethod?: string | null;
  authenticityReviewerId?: string | null;
  authenticityReviewedAt?: string | null;
  originType?: string | null;
}

export interface MessageVersion {
  id: string;
  versionNo: number;
  contentHash: string;
  publishedAt: string;
  availableAt: string;
  publishedBy: string;
}

export interface AuthenticityReview {
  expectedVersion: string;
  score: string;
  basis: string;
  method: string;
  reason: string;
}

export type MessageAction = 'publish' | 'withdraw' | 'delete';

export interface MessageCommand {
  expectedVersion: string;
  reason: string;
  publicationConfirmed?: boolean;
}

export interface ReferenceOptions<T> { items: T[] }
export interface CountryOption { countryCode: string; nameZh: string; enabled: boolean }
export interface ProvinceOption { adminRegionCode: string; displayName: string; enabled: boolean }
