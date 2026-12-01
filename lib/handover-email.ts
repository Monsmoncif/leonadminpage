/**
 * Determines whether the manual "Send Handover PDF via Gmail" button
 * should be displayed/enabled for a contract across Admin & Driver views.
 *
 * Rules:
 * - Hidden for Personalized contracts
 * - Hidden for Cancelled contracts
 * - Hidden for Completed / Returned contracts
 * - Hidden for Pending (not yet handed over) contracts
 * - Shown ONLY for handed-over / delivered active contracts
 */
export function canShowHandoverGmailButton(contract: any): boolean {
  if (!contract) return false;

  const isPersonalized = Boolean(
    contract.contractType === "Personalized" ||
      contract.personalizedPersonName ||
      contract.deliveryDriver === "Personal Use"
  );
  const isCancelled = contract.status === "Cancelled";
  const isCompletedOrReturned = Boolean(
    contract.status === "Completed" ||
      contract.deliveryStatus === "Returned" ||
      contract.returnedAt
  );

  if (isPersonalized || isCancelled || isCompletedOrReturned) {
    return false;
  }

  return Boolean(
    contract.deliveryStatus !== "Pending" &&
      (contract.deliveryStatus === "Delivered" ||
        contract.status === "Active" ||
        contract.deliveredAt ||
        contract.handoverCompletedAt)
  );
}
