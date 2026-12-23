export const requiresFirstUseAgreement = (
  metadata: Record<string, unknown> | undefined | null,
) => {
  if (!metadata) return false;
  if (metadata.terms_accepted_at || metadata.termsAcceptedAt) return false;
  return metadata.first_use_legal_agreement_required === true;
};
