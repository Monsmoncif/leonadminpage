export interface HandoverGmailViewer {
  role?: string;
  userId?: string;
  userName?: string;
}

function extractRefId(field: any): string {
  if (!field) return "";
  if (typeof field === "object") {
    return String(field._id?.toString?.() || field.id?.toString?.() || "");
  }
  return String(field);
}

/**
 * Checks whether a driver is allowed to send/view the handover Gmail button
 * for `contract`: ONLY when that driver created the contract OR performed its handover.
 */
export function isDriverOwnerForHandoverEmail(
  contract: any,
  viewer?: HandoverGmailViewer | null
): boolean {
  if (!contract || !viewer?.userId) return false;
  const viewerId = String(viewer.userId).trim();
  if (!viewerId) return false;

  const createdByUserId = extractRefId(contract.createdByUserId);
  const deliveredByUserId = extractRefId(contract.deliveredByUserId);
  const createdByRole = String(contract.createdByRole || "").toLowerCase();
  const deliveredByRole = String(contract.deliveredByRole || "").toLowerCase();

  // Explicit server-recorded attribution takes precedence
  if (createdByUserId || deliveredByUserId) {
    const createdByThisDriver =
      Boolean(createdByUserId) &&
      createdByUserId === viewerId &&
      (!createdByRole || createdByRole === "driver");

    const deliveredByThisDriver =
      Boolean(deliveredByUserId) &&
      deliveredByUserId === viewerId &&
      (!deliveredByRole || deliveredByRole === "driver");

    return createdByThisDriver || deliveredByThisDriver;
  }

  // Fallback for legacy contracts saved before createdByUserId / deliveredByUserId existed:
  if (deliveredByRole === "admin") return false;

  const deliveredByLabel = String(contract.deliveredBy || "").trim();
  if (deliveredByLabel && /^admin(\s|$)/i.test(deliveredByLabel)) {
    return false;
  }
  if (
    deliveredByLabel &&
    !/^driver$/i.test(deliveredByLabel) &&
    viewer.userName &&
    deliveredByLabel.toLowerCase() !== viewer.userName.trim().toLowerCase()
  ) {
    return false;
  }

  const deliveryDriverId = extractRefId(contract.deliveryDriverId);
  if (deliveryDriverId) {
    return deliveryDriverId === viewerId;
  }

  // Legacy Delivery contracts dispatched before deliveryDriverId separation used driverId;
  // Admin Shop contracts with returnDriverId or chauffeur driverId must NOT allow driver Gmail.
  const driverId = extractRefId(contract.driverId);
  if (driverId && contract.contractType === "Delivery") {
    return driverId === viewerId;
  }

  return false;
}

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
 * - When `viewer.role === "driver"`, shown ONLY if that driver created or handed over the contract
 */
export function canShowHandoverGmailButton(
  contract: any,
  viewer?: HandoverGmailViewer | null
): boolean {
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

  const isDeliveredActive = Boolean(
    contract.deliveryStatus !== "Pending" &&
      (contract.deliveryStatus === "Delivered" ||
        contract.status === "Active" ||
        contract.deliveredAt ||
        contract.handoverCompletedAt)
  );

  if (!isDeliveredActive) {
    return false;
  }

  if (viewer && String(viewer.role || "").toLowerCase() === "driver") {
    return isDriverOwnerForHandoverEmail(contract, viewer);
  }

  return true;
}
