"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { 
  User, 
  FileText, 
  CheckCircle,
  Search,
  ArrowRight,
  ArrowLeft,
  Calendar,
  MapPin,
  DollarSign,
  Clock,
  UserCheck,
  CheckCircle2,
  Loader2,
  Banknote,
  CreditCard,
  Coins,
  AlertCircle,
  Truck,
  Check,
  UserPlus,
  X,
  Camera,
  PenTool,
  RotateCcw,
  Gauge,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Trash2,
  Edit,
  Edit2,
  Building2
} from "lucide-react";
import { getClientCache, setClientCache, invalidateClientCache } from "@/lib/client-cache";
import { matchesUnitSearch } from "@/lib/unit-search";
import { ExecutiveCarIcon } from "@/components/icons/ExecutiveCarIcon";
import StatusBadge from "@/components/ui/StatusBadge";
import { useToast } from "@/components/providers/ToastProvider";
import CreateClientModal from "@/components/modals/CreateClientModal";
import CreateCompanyModal from "@/components/modals/CreateCompanyModal";
import CreateUnitModal from "@/components/modals/CreateUnitModal";
import AdditionalDriverModal from "@/components/modals/AdditionalDriverModal";
import SelectSecondDriverModal from "@/components/modals/SelectSecondDriverModal";
import FuelLevelSelector from "@/components/ui/FuelLevelSelector";
import PaymentMethodSelector from "@/components/ui/PaymentMethodSelector";
import RentalDaysControl from "@/components/ui/RentalDaysControl";
import { areDatesOverlapping } from "@/lib/date-overlap";
import {
  calculateRentalDays,
  formatRentalDuration,
  getBusinessTodayISO,
  getBusinessTimeFormatted,
  addDaysToISODate,
  formatDateToInput,
  computeEndDateForRentalDays,
  formatDateShort,
  formatDateWords,
} from "@/lib/date-utils";
import VehicleInspectionPhotoCapture, { VEHICLE_ANGLES, EXTRA_PHOTO_PREFIX, getExtraPhotoKeys, compressImage } from "@/components/ui/VehicleInspectionPhotoCapture";
import { DEFAULT_ADMIN_SIGNATURE } from "@/lib/default-admin-signature";
import ContractPdfPreview from "@/components/contracts/ContractPdfPreview";
import { buildPreviewContractData } from "@/lib/contract-preview";

const DELIVERY_STEPS = [
  { id: 1, title: "Car", icon: ExecutiveCarIcon },
  { id: 2, title: "Client (Optional)", icon: User },
  { id: 3, title: "Rental Data & Driver", icon: Truck },
  { id: 4, title: "Review & Dispatch", icon: CheckCircle },
];

const DELIVERY_EDIT_HANDED_OVER_STEPS = [
  { id: 1, title: "Car", icon: ExecutiveCarIcon },
  { id: 2, title: "Client (Optional)", icon: User },
  { id: 3, title: "Rental Data & Driver", icon: Truck },
  { id: 4, title: "Inspection Photos", icon: Camera },
  { id: 5, title: "Review & Save", icon: CheckCircle },
];

const SHOP_STEPS = [
  { id: 1, title: "Car", icon: ExecutiveCarIcon },
  { id: 2, title: "Client", icon: User },
  { id: 3, title: "Rental Data", icon: FileText },
  { id: 4, title: "Review & Create", icon: CheckCircle },
];

const SHOP_EDIT_HANDED_OVER_STEPS = [
  { id: 1, title: "Car", icon: ExecutiveCarIcon },
  { id: 2, title: "Client", icon: User },
  { id: 3, title: "Rental Data", icon: FileText },
  { id: 4, title: "Inspection Photos", icon: Camera },
  { id: 5, title: "Review & Save", icon: CheckCircle },
];

const DRIVER_STEPS = [
  { id: 1, title: "Car", icon: ExecutiveCarIcon },
  { id: 2, title: "Inspection Photos", icon: Camera },
  { id: 3, title: "Client", icon: User },
  { id: 4, title: "Rental Data", icon: FileText },
  { id: 5, title: "Review & Sign", icon: PenTool },
  { id: 6, title: "PDF Contract", icon: ShieldCheck },
];

const PERSONALIZED_STEPS = [
  { id: 1, title: "Car", icon: ExecutiveCarIcon },
  { id: 2, title: "Client", icon: User },
  { id: 3, title: "Dates & Sign", icon: Calendar },
];

function NewRentalAdminPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const contractId = searchParams.get("contractId") || searchParams.get("edit");
  const isEditMode = Boolean(contractId);
  const [editingContract, setEditingContract] = useState<any>(null);

  const toast = useToast();
  const { data: session } = useSession();
  const pathname = usePathname();
  const isDriver = (session?.user as any)?.role === "driver" || pathname?.startsWith("/driver");
  const currentUserId = (session?.user as any)?.id;

  const [currentStep, setCurrentStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  // Instant page transitions: Read from client cache (SWR pattern)
  const cachedUnits = typeof window !== "undefined" ? getClientCache<any[]>("units_list") : null;
  const cachedClients = typeof window !== "undefined" ? getClientCache<any[]>("clients_list") : null;
  const cachedDrivers = typeof window !== "undefined" ? getClientCache<any[]>("drivers_list") : null;

  const [units, setUnits] = useState<any[]>(cachedUnits || []);
  const [clients, setClients] = useState<any[]>(cachedClients || []);
  const [drivers, setDrivers] = useState<any[]>(cachedDrivers || []);
  const [isPageLoading, setIsPageLoading] = useState(
    !contractId && cachedUnits && cachedClients ? false : true
  );

  // Contract Type (defaults to Delivery for drivers, Shop for admins, or Personalized)
  const [contractType, setContractType] = useState<"Delivery" | "Shop" | "Personalized">("Shop");
  // Person name for Personalized bookings (who took the car)
  const [personName, setPersonName] = useState("");

  const currentDriver = drivers.find(d => 
    (d._id && String(d._id) === String(currentUserId)) || 
    (d.userId && String(d.userId) === String(currentUserId)) ||
    (d.email && session?.user?.email && d.email.toLowerCase() === session.user.email.toLowerCase())
  );
  const resolvedDriverId = currentDriver?._id || currentDriver?.userId || currentUserId || "";

  useEffect(() => {
    if (isDriver) {
      setContractType("Shop");
      const match = drivers.find(d => 
        (d._id && String(d._id) === String(currentUserId)) || 
        (d.userId && String(d.userId) === String(currentUserId)) ||
        (d.email && session?.user?.email && d.email.toLowerCase() === session.user.email.toLowerCase())
      );
      const targetId = match?._id || match?.userId || currentUserId || "";
      if (targetId) {
        setRentalData(prev => ({
          ...prev,
          deliveryDriverId: targetId,
          driverId: targetId,
        }));
      }
    }
  }, [isDriver, drivers, currentUserId, session]);

  // Search & Filter States
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);
  const [vehicleSearchQuery, setVehicleSearchQuery] = useState("");
  const [fleetFilter, setFleetFilter] = useState<"available" | "all">("all");
  const [visibleCarsCount, setVisibleCarsCount] = useState(4);

  useEffect(() => {
    setVisibleCarsCount(4);
  }, [vehicleSearchQuery, fleetFilter]);
  const [selectedClient, setSelectedClient] = useState<string | null>(null);
  const [clientSearchQuery, setClientSearchQuery] = useState("");
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [clientToEdit, setClientToEdit] = useState<any>(null);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [companyToEdit, setCompanyToEdit] = useState<any>(null);
  const [driverAddedClientIds, setDriverAddedClientIds] = useState<Record<string, boolean>>({});
  const [driverDraftContactMap, setDriverDraftContactMap] = useState<Record<string, { phone?: string; email?: string }>>({});
  const [hasFinishedContract, setHasFinishedContract] = useState(false);
  const [isCreateUnitModalOpen, setIsCreateUnitModalOpen] = useState(false);
  const [isSelectSecondDriverModalOpen, setIsSelectSecondDriverModalOpen] = useState(false);
  const [secondDriverClient, setSecondDriverClient] = useState<any | null>(null);
  const [isAddingForSecondDriver, setIsAddingForSecondDriver] = useState(false);
  const [additionalDriver, setAdditionalDriver] = useState({
    name: "",
    license: "",
    nationality: "",
    phone: "",
    expiry: "",
    issuedAt: "",
  });

  const handleSelectSecondDriver = (client: any) => {
    if (!client) return;
    setSecondDriverClient(client);
    setAdditionalDriver({
      name: client.name || "",
      license: client.licenseNumber || "",
      nationality: client.nationality || "",
      phone: isDriver ? "" : (client.phone || ""),
      expiry: client.licenseExpiry ? formatDateToInput(client.licenseExpiry) : "",
      issuedAt: client.address || "Dubai",
    });
    toast.success(`Selected "${client.name}" as Second Driver.`);
  };

  const handleRemoveSecondDriver = () => {
    setSecondDriverClient(null);
    setAdditionalDriver({
      name: "",
      license: "",
      nationality: "",
      phone: "",
      expiry: "",
      issuedAt: "",
    });
    toast.info("Second driver removed.");
  };

  const canEditClientRecord = (client: any): boolean => {
    if (!isDriver) return true;
    if (!client?._id || isEditMode || hasFinishedContract) return false;
    return Boolean(driverAddedClientIds[String(client._id)] || client.canDriverEdit);
  };

  const openEditClientRecord = (client: any) => {
    if (!canEditClientRecord(client)) return;
    const cid = String(client._id);
    const draftContact = driverDraftContactMap[cid];
    const enrichedClient = draftContact
      ? { ...client, _draftPhone: draftContact.phone, _draftEmail: draftContact.email }
      : client;
    const isCorp =
      client.customerType === "B2B" || client.clientType === "Corporate" || Boolean(client.companyName);
    if (isCorp) {
      setCompanyToEdit(enrichedClient);
      setIsCompanyModalOpen(true);
    } else {
      setClientToEdit(enrichedClient);
      setIsAddingForSecondDriver(false);
      setIsClientModalOpen(true);
    }
  };

  const syncSavedClientIntoState = (savedClient: any, wasEditing: boolean) => {
    if (!savedClient || !(savedClient._id || savedClient.id)) return;
    const cid = String(savedClient._id || savedClient.id);
    const { _draftPhone, _draftEmail, ...cleanClient } = savedClient;
    const clientRecord = {
      ...cleanClient,
      _id: cid,
      ...(isDriver && !isEditMode && !hasFinishedContract ? { canDriverEdit: true } : {}),
    };

    if (isDriver && !isEditMode && !hasFinishedContract) {
      if (!wasEditing) {
        setDriverAddedClientIds((prev) => ({ ...prev, [cid]: true }));
      }
      if (_draftPhone !== undefined || _draftEmail !== undefined) {
        setDriverDraftContactMap((prev) => ({
          ...prev,
          [cid]: { phone: _draftPhone, email: _draftEmail },
        }));
      }
    }

    setClients((prev) => {
      const idx = prev.findIndex((c) => String(c._id) === cid);
      const next = idx >= 0 ? prev.map((c, i) => (i === idx ? { ...c, ...clientRecord } : c)) : [clientRecord, ...prev];
      setClientCache("clients_list", next);
      return next;
    });
  };

  const handleClientModalSuccess = (newClient?: any) => {
    const wasEditing = Boolean(clientToEdit?._id);
    if (newClient) {
      syncSavedClientIntoState(newClient, wasEditing);
      if (isAddingForSecondDriver) {
        handleSelectSecondDriver(newClient);
        setIsAddingForSecondDriver(false);
        toast.success(`Registered "${newClient.name}" and automatically selected as Second Driver!`);
      } else {
        setSelectedClient(newClient._id || newClient.id);
        if (contractType === "Personalized") {
          setPersonName(newClient.name);
        }
        toast.success(wasEditing ? `Customer "${newClient.name}" updated successfully! (تم تحديث بيانات العميل بنجاح) ✓` : `Registered "${newClient.name}" and selected as Primary Customer!`);
      }
    }
    fetchClients();
    setIsClientModalOpen(false);
    setClientToEdit(null);
  };

  const handleCompanyModalSuccess = (newCompany?: any) => {
    const wasEditing = Boolean(companyToEdit?._id);
    if (newCompany) {
      syncSavedClientIntoState(newCompany, wasEditing);
      setSelectedClient(newCompany._id || newCompany.id);
      setRentalData(prev => ({ ...prev, customerType: "B2B" }));
      if (contractType === "Personalized") {
        setPersonName(newCompany.companyName || newCompany.name);
      }
    }
    fetchClients();
    setIsCompanyModalOpen(false);
    setCompanyToEdit(null);
  };

  const getCurrentFormattedTime = () => getBusinessTimeFormatted();

  // Form State — initialized in UAE (Asia/Dubai) calendar date so midnight UAE never reverts to UTC yesterday
  const hasManuallyEditedDatesRef = useRef(false);
  const hasManuallyEditedKmRef = useRef(false);
  const initialStartDate = getBusinessTodayISO();
  const [rentalData, setRentalData] = useState({
    driverId: "",
    deliveryDriverId: "",
    returnDriverId: "",
    rentalType: "Daily" as "Daily" | "Monthly",
    customerType: "B2C" as "B2C" | "B2B",
    startDate: initialStartDate,
    endDate: addDaysToISODate(initialStartDate, 7),
    checkoutTime: "10:00 AM",
    checkinTime: "",
    collectionAmount: 595, // Price driver or admin will collect for the rental
    advancePayment: 0, // Prepaid advance / عربون حجز السيارة
    dailyRate: 85,
    dailyKmLimit: 0,
    pricePerExtraKm: 0,
    depositAmount: 0,
    pickupLocation: "Main Office",
    dropoffLocation: "",
    notes: "",
    babySeatFee: 0,
    deliveryFee: 0,
    salikFees: 0,
    tintingFees: 0,
    cleaningFees: 0,
    checkoutFuelLevel: 100,
    checkoutMileage: 0,
    paymentMethod: "Cash" as string,
    paymentStatus: "Pending" as "Pending" | "Partial" | "Paid"
  });

  const [inspectionPhotos, setInspectionPhotos] = useState<Record<string, string>>({});

  // Confirm Get All Money & Proof State (for Drivers)
  const [isMoneyConfirmed, setIsMoneyConfirmed] = useState(false);
  const [moneyPhotos, setMoneyPhotos] = useState<string[]>([]);
  const [isUploadingMoneyPhoto, setIsUploadingMoneyPhoto] = useState(false);

  // Customer Signature Canvas State for Shop Contracts
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isContractPreviewConfirmed, setIsContractPreviewConfirmed] = useState(false);

  const getCanvasCoords = (canvas: HTMLCanvasElement, e: React.MouseEvent | React.TouchEvent) => {
    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;
    if ("touches" in e) {
      if (e.touches && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      } else if ("changedTouches" in e && (e as any).changedTouches?.length > 0) {
        clientX = (e as any).changedTouches[0].clientX;
        clientY = (e as any).changedTouches[0].clientY;
      }
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }

    // Exact 1:1 mapping from CSS display rect to internal canvas pixel buffer
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      scaleRatio: scaleX,
    };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    if ("touches" in e && e.cancelable) {
      e.preventDefault();
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setIsDrawing(true);
    const { x, y, scaleRatio } = getCanvasCoords(canvas, e);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.lineWidth = Math.max(2, 3 * scaleRatio);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0f172a";
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    if ("touches" in e && e.cancelable) {
      e.preventDefault();
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getCanvasCoords(canvas, e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      setSignatureData(canvas.toDataURL("image/png"));
    }
  };

  const clearSignature = () => {
    setSignatureData(null);
    if (editingContract) {
      setEditingContract((prev: any) => prev ? { ...prev, customerSignature: null } : null);
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  };

  // Admin / Company Signature State (Defaults to Official Seal & Signature)
  const adminCanvasRef = useRef<HTMLCanvasElement>(null);
  const [adminSignatureData, setAdminSignatureData] = useState<string | null>(DEFAULT_ADMIN_SIGNATURE);
  const [isDrawingAdmin, setIsDrawingAdmin] = useState(false);

  const startDrawingAdmin = (e: React.MouseEvent | React.TouchEvent) => {
    if ("touches" in e && e.cancelable) {
      e.preventDefault();
    }
    const canvas = adminCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setIsDrawingAdmin(true);
    const { x, y, scaleRatio } = getCanvasCoords(canvas, e);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.lineWidth = Math.max(2, 3 * scaleRatio);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0f172a";
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const drawAdmin = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawingAdmin) return;
    if ("touches" in e && e.cancelable) {
      e.preventDefault();
    }
    const canvas = adminCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getCanvasCoords(canvas, e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawingAdmin = () => {
    if (!isDrawingAdmin) return;
    setIsDrawingAdmin(false);
    const canvas = adminCanvasRef.current;
    if (canvas) {
      setAdminSignatureData(canvas.toDataURL("image/png"));
    }
  };

  const clearAdminSignature = () => {
    setAdminSignatureData(null);
    const canvas = adminCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  };

  const autoSignAdmin = () => {
    const canvas = adminCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const targetWidth = Math.round(rect.width * dpr);
    const targetHeight = Math.round(rect.height * dpr);

    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, targetWidth, targetHeight);

    const adminName = session?.user?.name || "Leon Car Rental";
    ctx.font = `italic bold ${Math.round(22 * dpr)}px 'Brush Script MT', 'Dancing Script', cursive, sans-serif`;
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(adminName, targetWidth / 2, targetHeight / 2 - Math.round(4 * dpr));

    ctx.beginPath();
    ctx.lineWidth = Math.round(2 * dpr);
    ctx.strokeStyle = "#0f172a";
    ctx.moveTo(targetWidth / 2 - Math.round(80 * dpr), targetHeight / 2 + Math.round(12 * dpr));
    ctx.quadraticCurveTo(
      targetWidth / 2,
      targetHeight / 2 + Math.round(20 * dpr),
      targetWidth / 2 + Math.round(80 * dpr),
      targetHeight / 2 + Math.round(10 * dpr)
    );
    ctx.stroke();

    setAdminSignatureData(canvas.toDataURL("image/png"));
    toast.success(`Admin signature applied (${adminName})`);
  };

  // Show Inspection Photos step in Edit Rental Contract ONLY when contract is NOT pending (i.e. already handed over)
  const isEditHandedOver = Boolean(
    isEditMode &&
    editingContract &&
    contractType !== "Personalized" &&
    editingContract.deliveryStatus !== "Pending" &&
    editingContract.status !== "Draft" &&
    (
      editingContract.status === "Active" ||
      editingContract.status === "Completed" ||
      editingContract.deliveryStatus === "Delivered" ||
      editingContract.deliveryStatus === "Returned" ||
      Boolean(editingContract.contractNumber) ||
      Boolean(editingContract.deliveredAt || editingContract.handoverCompletedAt) ||
      (Array.isArray(editingContract.inspectionPhotos) && editingContract.inspectionPhotos.some(Boolean))
    )
  );

  // Canvas initialization when reaching Review Step or Personalized Step 3 or when window resizes
  useEffect(() => {
    const isReviewStep = 
      (contractType === "Shop" && currentStep === (isDriver || isEditHandedOver ? 5 : 4)) || 
      (contractType === "Delivery" && currentStep === (isEditHandedOver ? 5 : 4)) ||
      (contractType === "Personalized" && currentStep === 3);
    if (!isReviewStep) return;

    const setupCanvases = () => {
      // 1. Customer canvas
      if (canvasRef.current) {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const dpr = Math.max(1, window.devicePixelRatio || 1);
          const targetWidth = Math.round(rect.width * dpr);
          const targetHeight = Math.round(rect.height * dpr);

          if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
            const currentImg = canvas.toDataURL();
            const prevSig = signatureData || (isEditMode ? editingContract?.customerSignature : null);
            const toDraw = prevSig || (canvas.width > 0 && currentImg.length > 100 ? currentImg : null);

            canvas.width = targetWidth;
            canvas.height = targetHeight;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              if (toDraw && typeof toDraw === "string" && toDraw.startsWith("data:image")) {
                const img = new Image();
                img.onload = () => {
                  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
                };
                img.src = toDraw;
              }
            }
          }
        }
      }

      // 2. Admin canvas
      if (adminCanvasRef.current) {
        const canvas = adminCanvasRef.current;
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const dpr = Math.max(1, window.devicePixelRatio || 1);
          const targetWidth = Math.round(rect.width * dpr);
          const targetHeight = Math.round(rect.height * dpr);

          if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
            const prevAdminSig = adminSignatureData;
            canvas.width = targetWidth;
            canvas.height = targetHeight;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              if (prevAdminSig && typeof prevAdminSig === "string" && prevAdminSig.startsWith("data:image")) {
                const img = new Image();
                img.onload = () => {
                  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
                };
                img.src = prevAdminSig;
              }
            }
          }
        }
      }
    };

    const t1 = setTimeout(setupCanvases, 50);
    const t2 = setTimeout(setupCanvases, 250);
    window.addEventListener("resize", setupCanvases);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", setupCanvases);
    };
  }, [currentStep, contractType, isDriver, isEditMode, isEditHandedOver]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (typeof document !== "undefined") {
      document.documentElement?.scrollTo({ top: 0, behavior: "smooth" });
      document.body?.scrollTo({ top: 0, behavior: "smooth" });
      document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Keep Daily KM Limit and Price per Extra KM synced with the selected vehicle's settings unless user edits manually
  useEffect(() => {
    if (isEditMode || !selectedVehicle || hasManuallyEditedKmRef.current) return;
    const v = units.find((u) => String(u._id) === String(selectedVehicle));
    if (!v) return;
    if (v.dailyKmLimit === undefined && v.pricePerExtraKm === undefined) return;
    const nextKmLimit = Number(v.dailyKmLimit) || 0;
    const nextExtraKm = Number(v.pricePerExtraKm) || 0;
    setRentalData((prev) => {
      if (prev.dailyKmLimit === nextKmLimit && prev.pricePerExtraKm === nextExtraKm) return prev;
      return {
        ...prev,
        dailyKmLimit: nextKmLimit,
        pricePerExtraKm: nextExtraKm,
      };
    });
  }, [isEditMode, selectedVehicle, units]);

  // Automatically scroll to top whenever the wizard step changes so user always sees the title and stepper
  useEffect(() => {
    scrollToTop();
    if (currentStep < 6) {
      setIsContractPreviewConfirmed(false);
    }
  }, [currentStep]);

  const STEPS = contractType === "Shop" 
    ? (isDriver ? DRIVER_STEPS : (isEditHandedOver ? SHOP_EDIT_HANDED_OVER_STEPS : SHOP_STEPS))
    : contractType === "Personalized" 
      ? PERSONALIZED_STEPS 
      : (isEditHandedOver ? DELIVERY_EDIT_HANDED_OVER_STEPS : DELIVERY_STEPS);
  const totalSteps = STEPS.length;

  const fetchUnits = async () => {
    try {
      const res = await fetch("/api/units?slim=true", { cache: "no-store" });
      const data = await res.json();
      const list = data.units || [];
      setUnits(list);
      setClientCache("units_list", list);
    } catch (e) {
      console.error("Failed to load units", e);
    }
  };

  const fetchClients = async () => {
    try {
      const res = await fetch("/api/clients?slim=true&skipStats=true", { cache: "no-store" });
      const data = await res.json();
      const list = data.clients || [];
      setClients(list);
      setClientCache("clients_list", list);
    } catch (e) {
      console.error("Failed to load clients", e);
    }
  };

  const fetchDrivers = async () => {
    try {
      const res = await fetch("/api/drivers?slim=true", { cache: "no-store" });
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data.drivers || []);
      setDrivers(list);
      setClientCache("drivers_list", list);
    } catch (e) {
      console.error("Failed to load drivers", e);
    }
  };

  const fetchContract = async () => {
    if (!contractId) return;
    try {
      const res = await fetch(`/api/contracts/${contractId}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Contract not found");
      const c = await res.json();
      setEditingContract(c);

      // 1. Contract Type
      const editType = c.contractType || (c.deliveryDriverId ? "Delivery" : "Shop");
      setContractType(editType);
      if (c.personalizedPersonName) {
        setPersonName(c.personalizedPersonName);
      } else if (editType === "Personalized" && c.additionalDriverName) {
        setPersonName(c.additionalDriverName);
      }

      // 2. Selected Vehicle & Client
      const unitId = c.unitId?._id || c.unitId || null;
      setSelectedVehicle(unitId);
      if (c.unitId && typeof c.unitId === "object" && c.unitId._id) {
        setUnits(prev => prev.some(u => u._id === c.unitId._id) ? prev : [c.unitId, ...prev]);
      }

      const clientId = c.clientId?._id || c.clientId || null;
      setSelectedClient(clientId);
      if (c.clientId && typeof c.clientId === "object" && c.clientId._id) {
        setClients(prev => prev.some(cl => cl._id === c.clientId._id) ? prev : [c.clientId, ...prev]);
      }

      // 3. Rental Data & Timing
      const editStart = c.startDate ? formatDateToInput(c.startDate) : getBusinessTodayISO();
      const editEnd = c.endDate ? formatDateToInput(c.endDate) : addDaysToISODate(editStart, 7);
      const days = calculateRentalDays(editStart, editEnd, c.checkoutTime, c.checkinTime);
      const editDailyRate = c.dailyRate || 85;
      const extraFees = (c.babySeatFees || 0) + (c.deliveryCharges || 0) + (c.salikFees || c.salikCharge || 0) + (c.tintingFees || 0) + (c.cleaningFees || 0);
      const rawCollection = c.collectionAmount !== undefined
        ? Number(c.collectionAmount)
        : (c.totalAmount !== undefined
            ? Math.max(0, Number(c.totalAmount) - extraFees)
            : (editDailyRate * days));
      const wasRoundedUpFromExtraHours =
        c.collectionAmount === undefined &&
        c.totalAmount !== undefined &&
        editDailyRate > 0 &&
        Number(c.totalDays) > days &&
        Math.abs(rawCollection - (editDailyRate * Number(c.totalDays))) <= 1;
      const editCollectionAmount = wasRoundedUpFromExtraHours
        ? Math.round(editDailyRate * days * 100) / 100
        : rawCollection;

      hasManuallyEditedDatesRef.current = true;
      setRentalData({
        driverId: c.driverId?._id || c.driverId || "",
        deliveryDriverId: c.deliveryDriverId?._id || c.deliveryDriverId || c.driverId?._id || c.driverId || "",
        returnDriverId: c.returnDriverId?._id || c.returnDriverId || "",
        rentalType: c.rentalType || (days >= 30 ? "Monthly" : "Daily"),
        customerType: c.customerType || "B2C",
        startDate: editStart,
        endDate: editEnd,
        checkoutTime: c.checkoutTime || "10:00 AM",
        checkinTime: c.checkinTime || "",
        collectionAmount: editCollectionAmount,
        advancePayment: c.advancePayment || 0,
        dailyRate: editDailyRate,
        dailyKmLimit: c.dailyKmLimit || 0,
        pricePerExtraKm: c.pricePerExtraKm || 0,
        depositAmount: c.depositAmount || 0,
        pickupLocation: c.pickupLocation || "Main Office",
        dropoffLocation: c.dropoffLocation || "",
        notes: c.notes || "",
        babySeatFee: c.babySeatFees || 0,
        deliveryFee: c.deliveryCharges || 0,
        salikFees: c.salikFees || c.salikCharge || 0,
        tintingFees: c.tintingFees || 0,
        cleaningFees: c.cleaningFees || 0,
        checkoutFuelLevel: c.checkoutFuelLevel !== undefined ? c.checkoutFuelLevel : 100,
        checkoutMileage: c.checkoutMileage !== undefined ? c.checkoutMileage : 0,
        paymentMethod: c.paymentMethod || "Cash",
        paymentStatus: c.paymentStatus || "Pending",
      });

      // 4. Second Driver
      if (c.additionalDriverName) {
        setAdditionalDriver({
          name: c.additionalDriverName || "",
          license: c.additionalDriverLicense || "",
          nationality: c.additionalDriverNationality || "",
          phone: c.additionalDriverPhone || "",
          expiry: c.additionalDriverExpiry ? formatDateToInput(c.additionalDriverExpiry) : "",
          issuedAt: c.additionalDriverIssuedAt || "",
        });
        setSecondDriverClient({
          name: c.additionalDriverName,
          licenseNumber: c.additionalDriverLicense,
          phone: c.additionalDriverPhone,
          nationality: c.additionalDriverNationality,
        });
      }

      // 5. Inspection Photos
      const initialPhotos: Record<string, string> = {};
      if (Array.isArray(c.inspectionPhotos)) {
        c.inspectionPhotos.forEach((url: string, idx: number) => {
          if (!url) return;
          if (VEHICLE_ANGLES[idx]) {
            initialPhotos[VEHICLE_ANGLES[idx]] = url;
          } else if (idx >= VEHICLE_ANGLES.length) {
            initialPhotos[`${EXTRA_PHOTO_PREFIX}${idx - VEHICLE_ANGLES.length + 1}`] = url;
          }
        });
      }
      setInspectionPhotos(initialPhotos);

      // Money Proof Photos
      if (Array.isArray(c.moneyPhotos)) {
        setMoneyPhotos(c.moneyPhotos);
        if (c.moneyPhotos.length > 0) setIsMoneyConfirmed(true);
      }

      // 6. Signatures
      if (c.customerSignature) {
        setSignatureData(c.customerSignature);
      }
      if (c.adminSignature) {
        setAdminSignatureData(c.adminSignature);
      } else {
        setAdminSignatureData(DEFAULT_ADMIN_SIGNATURE);
      }
    } catch (err: any) {
      console.error("Failed to load contract:", err);
      toast.error("Failed to load contract details for editing.");
    }
  };

  useEffect(() => {
    const promises: Promise<any>[] = [fetchUnits(), fetchClients(), fetchDrivers()];
    if (contractId) {
      promises.push(fetchContract());
    }
    Promise.all(promises).finally(() => {
      setIsPageLoading(false);
    });
  }, [contractId]);

  useEffect(() => {
    if (isEditMode) return;
    const syncBusinessTodayIfUntouched = () => {
      if (
        hasManuallyEditedDatesRef.current ||
        searchParams.get("startDate") ||
        searchParams.get("endDate")
      ) {
        return;
      }
      const liveToday = getBusinessTodayISO();
      setRentalData((prev) => {
        if (prev.startDate === liveToday) return prev;
        const prevDays = Math.max(
          1,
          calculateRentalDays(prev.startDate, prev.endDate, prev.checkoutTime, prev.checkinTime)
        );
        return {
          ...prev,
          startDate: liveToday,
          endDate: addDaysToISODate(liveToday, prevDays),
        };
      });
    };

    syncBusinessTodayIfUntouched();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") syncBusinessTodayIfUntouched();
    };
    window.addEventListener("focus", syncBusinessTodayIfUntouched);
    document.addEventListener("visibilitychange", handleVisibility);
    const intervalId = setInterval(syncBusinessTodayIfUntouched, 30000);
    return () => {
      window.removeEventListener("focus", syncBusinessTodayIfUntouched);
      document.removeEventListener("visibilitychange", handleVisibility);
      clearInterval(intervalId);
    };
  }, [isEditMode, searchParams]);

  const aiAutoPilotKeyRef = useRef<string>("");
  const [aiTriggerSubmit, setAiTriggerSubmit] = useState(false);

  // Leon Assistant Auto-Pilot & URL Parameter Pre-Selection
  useEffect(() => {
    if (isPageLoading || isEditMode) return;

    const paramUnitId = searchParams.get("unitId");
    const paramClientId = searchParams.get("clientId");
    const paramType = searchParams.get("contractType") as "Shop" | "Delivery" | "Personalized" | null;
    const paramDays = searchParams.get("days");
    const paramStep = searchParams.get("step");
    const isAutoPilot = searchParams.get("autoPilot") === "true";
    const isAutoSubmit = searchParams.get("autoSubmit") === "true";
    const openAddClient = searchParams.get("openAddClient") === "true";

    // Extra contract details spoken/typed to Leon Assistant
    const paramStartDate = searchParams.get("startDate");
    const paramEndDate = searchParams.get("endDate");
    const paramPrice = searchParams.get("price");
    const paramDailyRate = searchParams.get("dailyRate");
    const paramDeposit = searchParams.get("deposit");
    const paramAdvance = searchParams.get("advance");
    const paramPayment = searchParams.get("paymentMethod");
    const paramPickup = searchParams.get("pickupLocation");
    const paramCheckout = searchParams.get("checkoutTime");

    const currentQueryKey = searchParams.toString();
    const hasAssistantParams =
      paramUnitId || paramClientId || paramType || paramDays || paramStep || isAutoPilot || openAddClient ||
      paramStartDate || paramEndDate || paramPrice || paramDailyRate;
    if (!currentQueryKey || !hasAssistantParams || aiAutoPilotKeyRef.current === currentQueryKey) {
      return;
    }
    aiAutoPilotKeyRef.current = currentQueryKey;

    if (openAddClient) {
      setIsClientModalOpen(true);
    }

    if (paramType && ["Shop", "Delivery", "Personalized"].includes(paramType)) {
      setContractType(paramType);
    }

    // 1. Select Vehicle
    let chosenUnit = paramUnitId ? units.find((u) => String(u._id) === String(paramUnitId)) : null;
    if (!chosenUnit && paramUnitId) {
      fetchUnits();
    }
    if (!chosenUnit && isAutoPilot && units.length > 0) {
      chosenUnit =
        units.find((u) => u.status === "Available" && isUnitBookable(u)) ||
        units.find((u) => u.status === "Available") ||
        units[0];
    }

    const isValidDate = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s).getTime());

    if (chosenUnit) {
      setSelectedVehicle(chosenUnit._id);
    }

    if (chosenUnit || paramStartDate || paramEndDate || paramPrice || paramDays) {
      if (paramStartDate || paramEndDate || paramDays) {
        hasManuallyEditedDatesRef.current = true;
      }
      const startStr = isValidDate(paramStartDate) ? (paramStartDate as string) : getBusinessTodayISO();
      let daysCount = paramDays && !isNaN(Number(paramDays)) && Number(paramDays) > 0 ? Number(paramDays) : 3;
      let endStr: string;
      if (isValidDate(paramEndDate)) {
        endStr = paramEndDate as string;
        daysCount = Math.max(1, calculateRentalDays(startStr, endStr));
      } else {
        endStr = addDaysToISODate(startStr, daysCount);
      }

      const unitRate = Number(paramDailyRate) > 0 ? Number(paramDailyRate) : Number(chosenUnit?.dailyRate) || 85;
      const totalPrice = Number(paramPrice) > 0 ? Number(paramPrice) : unitRate * daysCount;
      const finalDailyRate = Number(paramPrice) > 0 ? Math.round((totalPrice / daysCount) * 100) / 100 : unitRate;

      setRentalData((prev) => ({
        ...prev,
        startDate: startStr,
        endDate: endStr,
        dailyRate: finalDailyRate,
        collectionAmount: totalPrice,
        dailyKmLimit: chosenUnit ? Number(chosenUnit.dailyKmLimit) || 0 : prev.dailyKmLimit,
        pricePerExtraKm: chosenUnit ? Number(chosenUnit.pricePerExtraKm) || 0 : prev.pricePerExtraKm,
        checkoutMileage: chosenUnit ? Number(chosenUnit.mileage) || 0 : prev.checkoutMileage,
        ...(paramDeposit && !isNaN(Number(paramDeposit)) ? { depositAmount: Number(paramDeposit) } : {}),
        ...(paramAdvance && !isNaN(Number(paramAdvance)) ? { advancePayment: Number(paramAdvance) } : {}),
        ...(paramPayment && ["Cash", "Card", "Crypto"].includes(paramPayment) ? { paymentMethod: paramPayment } : {}),
        ...(paramPickup ? { pickupLocation: paramPickup } : {}),
        ...(paramCheckout ? { checkoutTime: paramCheckout } : {}),
      }));
    }

    // 2. Select Client
    const paramClientName = searchParams.get("clientName");
    let chosenClient = paramClientId ? clients.find((c) => String(c._id) === String(paramClientId)) : null;
    if (!chosenClient && paramClientId) {
      if (paramClientName) {
        const synClient = {
          _id: paramClientId,
          name: paramClientName,
          phone: "N/A",
          status: "Active",
          customerType: "B2C",
        };
        setClients((prev) => [synClient, ...prev]);
        chosenClient = synClient;
      }
      fetchClients();
    }
    if (!chosenClient && isAutoPilot && clients.length > 0) {
      chosenClient = clients.find((c) => c.status === "Active") || clients[0];
    }

    if (chosenClient) {
      setSelectedClient(chosenClient._id);
      if (paramType === "Personalized" || contractType === "Personalized") {
        setPersonName(chosenClient.name || paramClientName || "");
      }
    } else if (paramClientId) {
      // Newly created client by Leon Assistant — select ID immediately and refresh clients list
      setSelectedClient(paramClientId);
      if (paramClientName) {
        setPersonName(paramClientName);
      }
      fetchClients();
    }

    if (paramType || chosenClient || paramClientName) {
      const label = chosenClient?.name || paramClientName || "";
      if (!isAutoPilot && (paramType || label)) {
        toast.success(
          `Leon Assistant set ${paramType ? `${paramType} contract` : "contract"}${label ? ` for ${label}` : ""}`
        );
      }
    }

    // 3. Step Advancement & Auto-Submit (Visible Step-by-Step Experience)
    const hasClientSelected = Boolean(chosenClient || paramClientId);
    if (isAutoPilot && chosenUnit && hasClientSelected) {
      const isPersonalizedFlow = paramType === "Personalized";

      // Step 1: Start at Step 1 (Car)
      setCurrentStep(1);

      // Step 2: Transition to Step 2 (Client) after 800ms
      const t1 = setTimeout(() => {
        setCurrentStep(2);
      }, 800);

      // Step 3: Transition to Step 3 (Dates & Pricing) after 1650ms
      const t2 = setTimeout(() => {
        setCurrentStep(3);
      }, 1650);

      // Step 4: Transition to Step 4 (Review) after 2500ms
      const t3 = isPersonalizedFlow
        ? null
        : setTimeout(() => {
            setCurrentStep(4);
          }, 2500);

      // Trigger submission after full visual review if autoSubmit was requested
      const t4 = isAutoSubmit
        ? setTimeout(() => {
            setAiTriggerSubmit(true);
          }, isPersonalizedFlow ? 2400 : 3600)
        : null;

      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        if (t3) clearTimeout(t3);
        if (t4) clearTimeout(t4);
      };
    } else if (paramStep && !isNaN(Number(paramStep))) {
      setCurrentStep(Math.min(4, Math.max(1, Number(paramStep))));
    } else if (chosenUnit && hasClientSelected) {
      // Visually progress through steps so user sees each section
      setCurrentStep(1);
      const t1 = setTimeout(() => setCurrentStep(2), 600);
      const t2 = setTimeout(() => setCurrentStep(3), 1200);
      const t3 = setTimeout(() => setCurrentStep(paramType === "Delivery" || paramType === "Personalized" ? 3 : 4), 1800);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    } else if (chosenUnit) {
      setCurrentStep(2);
    }
  }, [isPageLoading, isEditMode, units, clients, searchParams]);

  useEffect(() => {
    if (aiTriggerSubmit && selectedVehicle && (selectedClient || contractType === "Delivery")) {
      setAiTriggerSubmit(false);
      handleGenerate();
    }
  }, [aiTriggerSubmit, selectedVehicle, selectedClient, contractType]);

  const getUnitConflict = (unit: any, startDateStr?: string, endDateStr?: string, reqCheckoutTime?: string, reqCheckinTime?: string) => {
    if (!unit) return null;
    if (unit.status === "Maintenance" || unit.status === "Out of Service") {
      return { reason: unit.status };
    }
    const startStr = startDateStr || rentalData.startDate;
    const endStr = endDateStr || rentalData.endDate;
    if (!startStr || !endStr) return null;

    const checkoutT = reqCheckoutTime !== undefined ? reqCheckoutTime : rentalData.checkoutTime;
    const checkinT = reqCheckinTime !== undefined ? reqCheckinTime : rentalData.checkinTime;

    if (Array.isArray(unit.activeBookings) && unit.activeBookings.length > 0) {
      for (const booking of unit.activeBookings) {
        if (
          contractId && 
          (booking.contractId === contractId || 
           booking._id === contractId || 
           booking.id === contractId || 
           (editingContract?.contractNumber && String(booking.contractNumber) === String(editingContract.contractNumber)))
        ) {
          continue;
        }

        const bReturnTime = booking.checkinTime || booking.returnedAt || booking.checkoutTime || "10:00 AM";
        const bStartTime = booking.checkoutTime || "10:00 AM";

        if (areDatesOverlapping(
          booking.startDate, 
          booking.endDate, 
          startStr, 
          endStr,
          {
            timeStartA: bStartTime,
            timeEndA: bReturnTime,
            timeStartB: checkoutT || "10:00 AM",
            timeEndB: checkinT || checkoutT || "10:00 AM",
          }
        )) {
          return {
            reason: "Booked",
            startDate: booking.startDate,
            endDate: booking.endDate,
            contractNumber: booking.contractNumber || (booking.contractId ? booking.contractId.substring(0, 8).toUpperCase() : ""),
            returnTime: bReturnTime,
            startTime: bStartTime,
          };
        }
      }
    }
    return null;
  };

  const isUnitBookable = (unit: any, startDateStr?: string, endDateStr?: string, reqCheckoutTime?: string, reqCheckinTime?: string) => {
    if (!unit) return false;
    if (unit.status === "Maintenance" || unit.status === "Out of Service") return false;
    return !getUnitConflict(unit, startDateStr, endDateStr, reqCheckoutTime, reqCheckinTime);
  };

  const handleRemoveMoneyPhoto = (index: number) => {
    setMoneyPhotos((prev) => prev.filter((_, idx) => idx !== index));
    toast.info("Money photo removed.");
  };

  const handleMoneyPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsUploadingMoneyPhoto(true);
    try {
      const fileArray = Array.from(files);
      const uploadPromises = fileArray.map(async (file) => {
        const base64 = await compressImage(file);
        if (!base64) return null;
        const res = await fetch("/api/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: base64, folder: "money_proof" }),
        });
        if (res.ok) {
          const data = await res.json();
          return (data.url || null) as string | null;
        }
        return null;
      });

      const uploadedUrls = (await Promise.all(uploadPromises)).filter(Boolean) as string[];
      if (uploadedUrls.length > 0) {
        setMoneyPhotos((prev) => [...prev, ...uploadedUrls]);
        toast.success("Money proof photo(s) attached successfully.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to upload money photo.");
    } finally {
      setIsUploadingMoneyPhoto(false);
      if (e.target) e.target.value = "";
    }
  };

  const handleNext = () => {
    // Step 1: Vehicle selection (both Shop and Delivery)
    if (currentStep === 1) {
      if (!selectedVehicle) {
        toast.error("Please select a car first.");
        return;
      }
      const vehicle = units.find(u => u._id === selectedVehicle);
      if (vehicle && (vehicle.status === "Maintenance" || vehicle.status === "Out of Service")) {
        toast.error(`The selected car is currently in ${vehicle.status} and cannot be booked.`);
        return;
      }
    }

    // Validate dates order using canonical calendar strings (immune to timezone shifts)
    if (rentalData.startDate && rentalData.endDate) {
      if (formatDateToInput(rentalData.startDate) > formatDateToInput(rentalData.endDate)) {
        toast.error("Start date cannot be after expected end date. Please adjust the return date. (تاريخ البداية لا يمكن أن يكون بعد تاريخ الإرجاع)");
        return;
      }
    }

    // Personalized flow validation (Step 1: Car -> Step 2: Client -> Step 3: Dates & Create)
    if (contractType === "Personalized") {
      if (currentStep === 2) {
        if (!selectedClient) {
          toast.error("Please select a client first (يرجى اختيار العميل).");
          return;
        }
      }
    } else if (contractType === "Delivery") {
      // Step 2 (Client selection) is optional: user can select existing client or skip
      if (currentStep === 3) {
        if (!rentalData.deliveryDriverId) {
          toast.error("Please assign a delivery driver for this contract.");
          return;
        }

        const vehicle = units.find(u => u._id === selectedVehicle);
        const conflict = vehicle ? getUnitConflict(vehicle, rentalData.startDate, rentalData.endDate) : null;
        if (conflict && conflict.reason === "Booked") {
          const conflictStart = formatDateShort(conflict.startDate);
          const conflictEnd = formatDateShort(conflict.endDate);
          toast.error(`Date Conflict: You cannot make the same dates for two clients. This car is already booked from ${conflictStart} to ${conflictEnd}. Please choose different dates.`);
          return;
        }
      }
    } else {
      // Client validation:
      // - For Admin Shop, Client is step 2
      // - For Driver, Client is step 3 (Step 2 is Inspection Photos)
      if ((!isDriver && currentStep === 2) || (isDriver && currentStep === 3)) {
        if (!selectedClient) {
          toast.error("Please select a client first. (يرجى اختيار العميل أولاً)");
          return;
        }
      }

      if (currentStep === 3 && !isDriver) {
        const vehicle = units.find(u => u._id === selectedVehicle);
        const conflict = vehicle ? getUnitConflict(vehicle, rentalData.startDate, rentalData.endDate) : null;
        if (conflict && conflict.reason === "Booked") {
          const conflictStart = formatDateShort(conflict.startDate);
          const conflictEnd = formatDateShort(conflict.endDate);
          toast.error(`Date Conflict: You cannot make the same dates for two clients. This car is already booked from ${conflictStart} to ${conflictEnd}. Please choose different dates.`);
          return;
        }
      }



      // Driver: Rental Data is step 4 — check date conflict and handover mileage before review
      if (isDriver && currentStep === 4) {
        const vehicle = units.find(u => u._id === selectedVehicle);
        const conflict = vehicle ? getUnitConflict(vehicle, rentalData.startDate, rentalData.endDate) : null;
        if (conflict && conflict.reason === "Booked") {
          const conflictStart = formatDateShort(conflict.startDate);
          const conflictEnd = formatDateShort(conflict.endDate);
          toast.error(`Date Conflict: You cannot make the same dates for two clients. This car is already booked from ${conflictStart} to ${conflictEnd}. Please choose different dates.`);
          return;
        }
        if (!rentalData.checkoutMileage || Number(rentalData.checkoutMileage) <= 0) {
          toast.error("يرجى إدخال عداد الكيلومترات عند التسليم (Please enter the Handover Mileage).");
          return;
        }
        if (!isMoneyConfirmed) {
          toast.error("يرجى تأكيد استلام كامل المبلغ (Please check 'Confirm Get All Money' before proceeding).");
          return;
        }
      }

      // Driver: Review & Sign is step 5 — require customer signature before viewing PDF contract
      if (isDriver && currentStep === 5) {
        if (!signatureData && !editingContract?.customerSignature) {
          toast.error("يرجى توقيع العميل أولاً قبل معاينة العقد (Please capture customer signature before viewing the PDF contract).");
          document.getElementById("customer-signature-box")?.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      }
    }

    if (currentStep < totalSteps) {
      setCurrentStep(c => c + 1);
      scrollToTop();
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(c => c - 1);
      scrollToTop();
    }
  };

  // Submit contract to API
  const handleGenerate = async () => {
    setIsLoading(true);
    try {
      if (rentalData.startDate && rentalData.endDate) {
        if (formatDateToInput(rentalData.startDate) > formatDateToInput(rentalData.endDate)) {
          toast.error("Start date cannot be after expected end date. (تاريخ البداية لا يمكن أن يكون بعد تاريخ الإرجاع)");
          setIsLoading(false);
          return;
        }
      }

      if (!selectedVehicle) {
        toast.error("Please select a car.");
        setIsLoading(false);
        return;
      }

      // Shop contracts require a client
      if (contractType === "Shop" && !selectedClient) {
        toast.error("Please select a client.");
        setIsLoading(false);
        return;
      }

      // Driver contracts require customer signature
      if (isDriver && !signatureData && !editingContract?.customerSignature) {
        toast.error("يرجى توقيع العميل أولاً قبل إنشاء العقد (Please have the client sign before completing the contract).");
        setIsLoading(false);
        return;
      }

      // Driver contracts require handover mileage and money confirmation
      if (isDriver && !isEditMode) {
        if (!rentalData.checkoutMileage || Number(rentalData.checkoutMileage) <= 0) {
          toast.error("يرجى إدخال عداد الكيلومترات عند التسليم (Please enter the Handover Mileage).");
          setIsLoading(false);
          return;
        }
        if (!isMoneyConfirmed) {
          toast.error("يرجى تأكيد استلام كامل المبلغ (Please check 'Confirm Get All Money' before completing the contract).");
          setIsLoading(false);
          return;
        }
      }

      // Driver contracts require reviewing and confirming the official PDF contract on Step 6
      if (isDriver && (!isEditMode || currentStep === 6) && !isContractPreviewConfirmed) {
        toast.error("يرجى مراجعة العقد وتأكيد صحة البيانات أولاً (Please review the PDF contract and confirm all information is correct).");
        document.getElementById("contract-preview-confirm-box")?.scrollIntoView({ behavior: "smooth", block: "center" });
        setIsLoading(false);
        return;
      }

      // Delivery contracts require a driver
      if (contractType === "Delivery" && !rentalData.deliveryDriverId) {
        toast.error("Please assign a delivery driver.");
        setIsLoading(false);
        return;
      }

      // Personalized contracts require a client
      if (contractType === "Personalized" && !selectedClient) {
        toast.error("Please select a client (يرجى اختيار العميل).");
        setIsLoading(false);
        return;
      }

      const finalAdminSignature = adminSignatureData || DEFAULT_ADMIN_SIGNATURE;

      const vehicle = units.find(u => u._id === selectedVehicle);
      const conflict = vehicle ? getUnitConflict(vehicle, rentalData.startDate, rentalData.endDate) : null;
      if (conflict) {
        if (conflict.reason === "Booked") {
          const conflictStart = formatDateShort(conflict.startDate);
          const conflictEnd = formatDateShort(conflict.endDate);
          toast.error(`Date Conflict: This car is already booked from ${conflictStart} to ${conflictEnd}. Please select different dates.`);
        } else {
          toast.error(`The selected car is currently in ${conflict.reason} and cannot be booked.`);
        }
        setIsLoading(false);
        return;
      }

      const totalDays = calculateRentalDays(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime);
      const collectionPrice = Number(rentalData.collectionAmount || 0);
      const calculatedDailyRate = totalDays > 0 ? Math.round((collectionPrice / totalDays) * 100) / 100 : collectionPrice;
      const extraFees = Number(rentalData.babySeatFee || 0) + Number(rentalData.deliveryFee || 0);
      const totalAmount = collectionPrice + extraFees;
      const advancePaid = Number(rentalData.advancePayment || 0);
      const determinedPaymentStatus = rentalData.paymentStatus !== "Pending" 
        ? rentalData.paymentStatus 
        : (advancePaid >= totalAmount ? "Paid" : (advancePaid > 0 ? "Partial" : "Pending"));

      const contractPayload: any = {
        unitId: selectedVehicle,
        contractType: contractType,
        rentalType: rentalData.rentalType,
        customerType: rentalData.customerType,
        startDate: rentalData.startDate,
        endDate: rentalData.endDate,
        dailyRate: calculatedDailyRate,
        dailyKmLimit: Number(rentalData.dailyKmLimit),
        pricePerExtraKm: Number(rentalData.pricePerExtraKm),
        depositAmount: Number(rentalData.depositAmount),
        advancePayment: advancePaid,
        pickupLocation: rentalData.pickupLocation,
        dropoffLocation: rentalData.dropoffLocation || "",
        checkoutTime: rentalData.checkoutTime || "Pending Handover",
        checkinTime: rentalData.checkinTime || "",
        notes: rentalData.notes,
        babySeatFees: Number(rentalData.babySeatFee || 0),
        deliveryCharges: Number(rentalData.deliveryFee || 0),
        salikFees: Number(rentalData.salikFees || 0),
        tintingFees: Number(rentalData.tintingFees || 0),
        cleaningFees: Number(rentalData.cleaningFees || 0),
        checkoutFuelLevel: Number(rentalData.checkoutFuelLevel || 100),
        checkoutMileage: Number(rentalData.checkoutMileage || units.find(u => u._id === selectedVehicle)?.mileage || 0),
        paymentMethod: rentalData.paymentMethod,
        paymentStatus: determinedPaymentStatus,
        customerSignature: signatureData || editingContract?.customerSignature || null,
        adminSignature: finalAdminSignature,
        inspectionPhotos: [
          ...VEHICLE_ANGLES.map(angle => inspectionPhotos[angle] || ""),
          ...getExtraPhotoKeys(inspectionPhotos).map(k => inspectionPhotos[k]),
        ],
        moneyPhotos: moneyPhotos || [],
        totalAmount,
        additionalDriverName: additionalDriver.name.trim() || (contractType === "Personalized" ? personName.trim() : ""),
        additionalDriverLicense: additionalDriver.license.trim(),
        additionalDriverNationality: additionalDriver.nationality.trim(),
        additionalDriverPhone: additionalDriver.phone.trim(),
        additionalDriverExpiry: additionalDriver.expiry,
        additionalDriverIssuedAt: additionalDriver.issuedAt.trim(),
        ...(isEditMode && editingContract?.status && { status: editingContract.status }),
      };

      if (isDriver) {
        contractPayload.isDriver = true;
        contractPayload.driverId = resolvedDriverId || currentUserId;
        contractPayload.deliveryDriverId = resolvedDriverId || currentUserId;
        contractPayload.clientId = selectedClient;
        if (!isEditMode) {
          contractPayload.status = "Active";
          contractPayload.deliveryStatus = "Delivered";
          contractPayload.isDispatched = true;
          contractPayload.deliveredBy = (session?.user as any)?.name || "Driver";
          contractPayload.handoverCompletedAt = new Date().toISOString();
          contractPayload.deliveredAt = new Date().toISOString();
          contractPayload.notifyClient = true;
        }
      } else if (contractType === "Personalized") {
        const clientObj = clients.find(c => c._id === selectedClient);
        contractPayload.clientId = selectedClient;
        contractPayload.personalizedPersonName = clientObj?.name || personName.trim() || "Personal Use";
        contractPayload.dailyRate = 0;
        contractPayload.collectionAmount = 0;
        contractPayload.totalAmount = 0;
        contractPayload.depositAmount = 0;
        contractPayload.advancePayment = 0;
        contractPayload.babySeatFees = 0;
        contractPayload.deliveryCharges = 0;
        contractPayload.salikFees = 0;
        contractPayload.tintingFees = 0;
        contractPayload.cleaningFees = 0;
        contractPayload.dailyKmLimit = 0;
        contractPayload.pricePerExtraKm = 0;
        contractPayload.paymentMethod = "Personal / Free";
        contractPayload.paymentStatus = "Paid";
        if (!isEditMode) {
          contractPayload.status = "Active";
          contractPayload.deliveryStatus = "Delivered";
          contractPayload.isDispatched = true;
        }
      } else if (contractType === "Delivery") {
        contractPayload.driverId = rentalData.deliveryDriverId;
        contractPayload.deliveryDriverId = rentalData.deliveryDriverId;
        if (selectedClient) {
          contractPayload.clientId = selectedClient;
        }
        if (!isEditMode) {
          contractPayload.deliveryStatus = "Pending";
          contractPayload.status = "Draft";
        }
      } else {
        contractPayload.clientId = selectedClient;
        if (!isEditMode) {
          contractPayload.deliveryStatus = "Pending";
          contractPayload.status = "Draft";
        }
      }

      const url = isEditMode ? `/api/contracts/${contractId}` : "/api/contracts";
      const method = isEditMode ? "PUT" : "POST";

      const contractRes = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(contractPayload)
      });

      if (!contractRes.ok) {
        const err = await contractRes.json();
        toast.error(err.error || (isEditMode ? "Failed to update contract" : "Failed to create booking"));
        setIsLoading(false);
        return;
      }

      // Lock driver client editing immediately once the contract has been created
      if (!isEditMode && selectedClient) {
        setHasFinishedContract(true);
        setDriverAddedClientIds({});
        setDriverDraftContactMap({});
        setClients((prev) => {
          const updated = prev.map((c) =>
            String(c._id) === String(selectedClient) ? { ...c, canDriverEdit: false } : c
          );
          setClientCache("clients_list", updated);
          return updated;
        });
      }

      if (isEditMode) {
        invalidateClientCache("contracts");
        toast.success("Contract updated successfully! (تم حفظ التعديلات بنجاح)");
      } else if (isDriver) {
        toast.success("Contract created & sent to client directly! (تم إنشاء العقد وتفعيله وإرساله للعميل مباشرة)");
      } else if (contractType === "Personalized") {
        toast.success("Personalized Booking Created! The vehicle is now marked as booked in the fleet. (تم إنشاء الحجز الشخصي وحجز السيارة بنجاح)");
      } else if (contractType === "Delivery") {
        toast.success("Delivery Booking Created! Click 'Dispatch' in the contracts table to send the task to the driver. (تم إنشاء حجز التسليم! اضغط على إرسال لإرسال المهمة للسائق)");
      } else {
        toast.success("Shop Booking Created! Click 'Hand Over' in the contracts table when handing the car to the client. (تم إنشاء الحجز بنجاح! اضغط على 'تسليم' عند تسليم السيارة للعميل)");
      }
      if (isDriver) {
        router.push("/driver");
      } else {
        router.push("/bookings");
      }
    } catch (error) {
      console.error(error);
      toast.error("An error occurred while creating booking");
      setIsLoading(false);
    }
  };

  // Filter Units: Show vehicles available for the selected dates by default
  const availableUnits = units.filter(u => isUnitBookable(u, rentalData.startDate, rentalData.endDate));
  const baseUnits = fleetFilter === "available" ? availableUnits : units;
  const filteredUnits = baseUnits.filter((u) => matchesUnitSearch(u, vehicleSearchQuery));

  // Filter Clients based on Customer Type (B2C vs B2B)
  const isB2B = rentalData.customerType === "B2B";
  const typeFilteredClients = clients.filter((c: any) => {
    const isClientCorporate = c.customerType === "B2B" || c.clientType === "Corporate" || Boolean(c.companyName);
    return isB2B ? isClientCorporate : !isClientCorporate;
  });

  const filteredClients = clientSearchQuery
    ? typeFilteredClients.filter(c =>
        c.name?.toLowerCase().includes(clientSearchQuery.toLowerCase()) ||
        c.companyName?.toLowerCase().includes(clientSearchQuery.toLowerCase()) ||
        (!isDriver && c.phone?.toLowerCase().includes(clientSearchQuery.toLowerCase())) ||
        c.idNumber?.toLowerCase().includes(clientSearchQuery.toLowerCase()) ||
        c.trn?.toLowerCase().includes(clientSearchQuery.toLowerCase())
      )
    : (() => {
        const top8 = typeFilteredClients.slice(0, 8);
        if (selectedClient && !top8.some(c => c._id === selectedClient)) {
          const selected = typeFilteredClients.find(c => c._id === selectedClient);
          if (selected) return [selected, ...top8];
        }
        return top8;
      })();

  if (isPageLoading) {
    return (
      <div className="w-full max-w-7xl mx-auto space-y-6 pb-20 animate-pulse">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="h-8 w-64 bg-gray-200 rounded-lg"></div>
            <div className="h-4 w-96 bg-gray-200 rounded-lg mt-3"></div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-8 flex items-center justify-between">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gray-200"></div>
              <div className="w-16 h-2 bg-gray-200 rounded-full hidden sm:block"></div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 min-h-[400px]">
          <div className="h-6 w-48 bg-gray-200 rounded-lg mb-6"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
             {[1, 2, 3].map(i => (
               <div key={i} className="h-48 bg-gray-100 rounded-xl"></div>
             ))}
          </div>
        </div>
      </div>
    );
  }

  // ===================== RENDER HELPERS =====================

  const renderVehicleSelector = () => (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-text-primary">Select Car</h2>
          <p className="text-[11px] text-text-muted">Select an available car to assign to this contract</p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <div className="flex items-center bg-gray-100 p-0.5 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setFleetFilter("all")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                fleetFilter === "all"
                  ? "bg-white text-brand shadow-2xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              All Cars ({units.length})
            </button>
            <button
              type="button"
              onClick={() => setFleetFilter("available")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                fleetFilter === "available"
                  ? "bg-white text-brand shadow-2xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Available ({availableUnits.length})
            </button>
          </div>

          <div className="relative w-full sm:w-56">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Search by make, model, plate..."
              value={vehicleSearchQuery}
              onChange={(e) => setVehicleSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-gray-50 border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsCreateUnitModalOpen(true)}
            className="px-3 py-1.5 bg-brand text-white rounded-lg text-[11px] font-semibold hover:bg-brand-dark transition-colors flex items-center justify-center gap-1.5 shrink-0 shadow-2xs cursor-pointer"
          >
            <ExecutiveCarIcon size={13} />
            <span>+ New Car (إضافة سيارة)</span>
          </button>
        </div>
      </div>

      {filteredUnits.length === 0 ? (
        <div className="text-center py-8 border-2 border-dashed border-border rounded-xl bg-gray-50/50">
          <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-2.5 border border-red-100">
            <AlertCircle size={22} />
          </div>
          <p className="text-xs font-bold text-text-primary">
            {fleetFilter === "available" ? "No Available Cars" : "No matching cars found"}
          </p>
          <p className="text-[11px] text-text-muted mt-0.5 max-w-sm mx-auto">
            {fleetFilter === "available" 
              ? "All cars are currently booked or under maintenance. Switch to All Cars to view fleet."
              : "No cars match your search keywords. Try searching by make, model, or license plate."}
          </p>
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => setIsCreateUnitModalOpen(true)}
              className="px-3.5 py-2 bg-brand hover:bg-brand-dark text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            >
              <ExecutiveCarIcon size={13} />
              <span>+ Add Vehicle to Fleet (إضافة سيارة جديدة)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {(() => {
              const currentLimit = Math.min(visibleCarsCount, filteredUnits.length);
              const topCars = filteredUnits.slice(0, currentLimit);
              if (selectedVehicle && !topCars.some(u => u._id === selectedVehicle)) {
                const sel = filteredUnits.find(u => u._id === selectedVehicle);
                if (sel) return [...topCars, sel];
              }
              return topCars;
            })().map((unit) => {
              const isSelected = selectedVehicle === unit._id;
              const conflict = getUnitConflict(unit, rentalData.startDate, rentalData.endDate);
              const isAvailable = !conflict;

              return (
                <div
                  key={unit._id}
                  onClick={() => {
                    if (unit.status === "Maintenance" || unit.status === "Out of Service") {
                      toast.error(`This car is currently in ${unit.status} and cannot be booked.`);
                      return;
                    }
                    setSelectedVehicle(unit._id);
                    hasManuallyEditedKmRef.current = false;
                    const days = calculateRentalDays(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime);
                    const defaultRate = unit.dailyRate || 85;
                    setRentalData(prev => ({
                      ...prev,
                      dailyRate: defaultRate,
                      collectionAmount: defaultRate * days,
                      dailyKmLimit: Number(unit.dailyKmLimit) || 0,
                      pricePerExtraKm: Number(unit.pricePerExtraKm) || 0,
                      checkoutMileage: unit.mileage || 0,
                    }));

                    if (conflict && conflict.reason === "Booked") {
                      const conflictStart = formatDateShort(conflict.startDate);
                      const conflictEnd = formatDateShort(conflict.endDate);
                      toast.info(`Selected ${unit.make} ${unit.model}. Note: It is booked from ${conflictStart} to ${conflictEnd}. Please choose non-overlapping dates.`);
                    } else {
                      toast.success(`Selected ${unit.make} ${unit.model} (${unit.plate})`);
                    }
                  }}
                  className={`bg-card rounded-xl border p-3.5 flex flex-col transition-all group cursor-pointer card-hover ${
                    isSelected 
                      ? "border-brand bg-brand-light/20 ring-2 ring-brand/30 shadow-sm" 
                      : "border-border shadow-2xs hover:border-gray-300"
                  }`}
                >
                  <div className="flex justify-between items-start gap-1.5 mb-1.5">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-text-muted font-bold truncate">
                        {unit.make} • {unit.year || new Date().getFullYear()}
                      </p>
                      <h3 className="text-xs sm:text-sm font-bold text-text-primary leading-tight truncate">{unit.model}</h3>
                    </div>
                    {isSelected ? (
                      <span className="bg-brand text-white p-0.5 rounded-full shrink-0"><CheckCircle2 size={14} /></span>
                    ) : conflict?.reason === "Booked" ? (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                        Booked ({formatDateShort(conflict.startDate)} - {formatDateShort(conflict.endDate)})
                      </span>
                    ) : unit.status === "Maintenance" || unit.status === "Out of Service" ? (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-50 text-red-700 border border-red-200 shrink-0">
                        {unit.status}
                      </span>
                    ) : (
                      <StatusBadge variant="available" text="Available" />
                    )}
                  </div>
                  
                  <div className="flex-1 flex items-center justify-center min-h-[85px] my-1.5 relative bg-gray-50/70 rounded-lg border border-gray-100 group-hover:bg-gray-100/60 transition-colors">
                    {unit.images && unit.images.length > 0 ? (
                      <img src={unit.images[0]} alt={unit.model} className="max-w-full max-h-20 object-contain drop-shadow-2xs group-hover:scale-105 transition-transform duration-300" />
                    ) : (
                      <ExecutiveCarIcon size={32} className="text-gray-300" />
                    )}
                  </div>

                  <div className="pt-2 border-t border-border flex items-center justify-between text-[11px]">
                    <span className="font-mono text-text-muted bg-gray-100 px-1.5 py-0.5 rounded text-[10px]">{unit.plate}</span>
                    <div>
                      <span className="text-xs sm:text-sm font-bold text-text-primary">AED {unit.dailyRate || 85}</span>
                      <span className="text-text-muted text-[10px]">/day</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredUnits.length > visibleCarsCount && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCarsCount((prev) => prev + 4)}
                className="px-4 py-1.5 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-2xs hover:shadow cursor-pointer w-full sm:w-auto"
              >
                <span>More</span>
                <ChevronDown size={14} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderClientSelector = () => {
    const selectedClientObj = clients.find(c => c._id === selectedClient);
    const secondDriverName = secondDriverClient?.name || additionalDriver.name;
    const secondDriverLicense = secondDriverClient?.licenseNumber || additionalDriver.license;
    const secondDriverPhone = secondDriverClient?.phone || additionalDriver.phone;
    const isB2BMode = rentalData.customerType === "B2B";

    return (
      <div className="space-y-4 animate-fade-in-up">
        {/* Customer Type Selection FIRST: B2C (Individual) vs B2B (Corporate) */}
        <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-border shadow-2xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 shrink-0">
              {isB2BMode ? (
                <Building2 size={14} className="text-brand shrink-0" />
              ) : (
                <User size={14} className="text-brand shrink-0" />
              )}
              <span className="text-xs font-bold text-text-primary whitespace-nowrap">
                Customer Type (نوع العميل)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-gray-100 rounded-lg w-full md:w-auto md:min-w-[380px]">
              <button
                type="button"
                onClick={() => {
                  if (rentalData.customerType !== "B2C") {
                    setRentalData(prev => ({ ...prev, customerType: "B2C" }));
                    if (selectedClientObj && (selectedClientObj.customerType === "B2B" || selectedClientObj.clientType === "Corporate" || selectedClientObj.companyName)) {
                      setSelectedClient(null);
                    }
                  }
                }}
                className={`py-1.5 px-3 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  !isB2BMode
                    ? "bg-brand text-white shadow-2xs"
                    : "text-text-secondary hover:text-text-primary hover:bg-white/60"
                }`}
              >
                <User size={12} className="shrink-0" />
                <span className="whitespace-nowrap">B2C (Individual / فردي)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (rentalData.customerType !== "B2B") {
                    setRentalData(prev => ({ ...prev, customerType: "B2B" }));
                    if (selectedClientObj && selectedClientObj.customerType !== "B2B" && selectedClientObj.clientType !== "Corporate" && !selectedClientObj.companyName) {
                      setSelectedClient(null);
                    }
                  }
                }}
                className={`py-1.5 px-3 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  isB2BMode
                    ? "bg-brand text-white shadow-2xs"
                    : "text-text-secondary hover:text-text-primary hover:bg-white/60"
                }`}
              >
                <Building2 size={12} className="shrink-0" />
                <span className="whitespace-nowrap">B2B (Corporate / شركات)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Step Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-text-primary flex items-center gap-1.5">
              {isB2BMode ? (
                <>
                  <Building2 size={15} className="text-brand" />
                  <span>Select Company (اختيار الشركة)</span>
                </>
              ) : (
                <>
                  <User size={15} className="text-brand" />
                  <span>Select Customer (اختيار العميل)</span>
                </>
              )}
            </h2>
            <p className="text-[11px] text-text-muted">
              {isB2BMode
                ? "Click a company card to select, or click \"+ New Company\" to add company name"
                : "Click a customer card to select, or register a new one"}
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                placeholder={
                  isB2BMode
                    ? (isDriver ? "Search company name, TRN..." : "Search company name, phone, TRN...")
                    : (isDriver ? "Search by name or license..." : "Search by name, phone, license...")
                }
                value={clientSearchQuery}
                onChange={(e) => setClientSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-gray-50 border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
              />
            </div>
            {isB2BMode ? (
              <button
                type="button"
                onClick={() => {
                  setCompanyToEdit(null);
                  setIsCompanyModalOpen(true);
                }}
                className="px-3 py-1.5 bg-brand text-white rounded-lg text-[11px] font-semibold hover:bg-brand-dark transition-colors flex items-center gap-1.5 shrink-0 shadow-2xs cursor-pointer"
              >
                <Building2 size={13} />
                <span>+ New Company</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsAddingForSecondDriver(false);
                  setClientToEdit(null);
                  setIsClientModalOpen(true);
                }}
                className="px-3 py-1.5 bg-brand text-white rounded-lg text-[11px] font-semibold hover:bg-brand-dark transition-colors flex items-center gap-1.5 shrink-0 shadow-2xs cursor-pointer"
              >
                <UserCheck size={13} />
                <span>+ New Client</span>
              </button>
            )}
            {/* Compact 2nd Driver Icon Button */}
            <button
              type="button"
              onClick={() => setIsSelectSecondDriverModalOpen(true)}
              className={`relative p-1.5 rounded-lg border transition-all cursor-pointer shrink-0 group ${
                secondDriverName
                  ? "bg-red-50 border-red-300 text-red-700 hover:bg-red-100"
                  : "bg-gray-50 border-border text-text-muted hover:border-red-400 hover:text-red-600 hover:bg-red-50/50"
              }`}
              title={secondDriverName ? `2nd Driver: ${secondDriverName}` : "Add 2nd Driver (إضافة سائق ثاني)"}
            >
              <User size={15} />
              <span className={`absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full text-white text-[8px] font-black flex items-center justify-center shadow-2xs ${
                secondDriverName ? "bg-red-600" : "bg-gray-400 group-hover:bg-red-600"
              }`}>
                2
              </span>
            </button>
          </div>
        </div>

        {/* Selection Chips — only when someone is selected */}
        {(selectedClientObj || secondDriverName) && (
          <div className="flex flex-wrap items-center gap-2">
            {selectedClientObj && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand/8 border border-brand/20">
                <span className="w-4 h-4 rounded-full text-white text-[8px] font-black flex items-center justify-center bg-brand">1</span>
                <span className="text-[11px] font-semibold text-text-primary truncate max-w-[150px]">
                  {selectedClientObj.companyName || selectedClientObj.name}
                </span>
                <CheckCircle2 size={12} className="text-brand shrink-0" />
                {canEditClientRecord(selectedClientObj) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditClientRecord(selectedClientObj);
                    }}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-brand/10 text-brand hover:bg-brand/20 transition-colors cursor-pointer text-[10px] font-bold"
                    title="Edit customer details before finishing contract"
                  >
                    <Edit2 size={10} />
                    {isDriver && <span>Edit</span>}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedClient(null)}
                  className="text-gray-400 hover:text-red-600 transition-colors cursor-pointer ml-0.5"
                  title="Remove selection"
                >
                  <X size={12} />
                </button>
              </div>
            )}
            {secondDriverName && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-200">
                <span className="w-4 h-4 rounded-full bg-red-600 text-white text-[8px] font-black flex items-center justify-center">2</span>
                <span className="text-[11px] font-semibold text-text-primary truncate max-w-[140px]">{secondDriverName}</span>
                {secondDriverLicense && (
                  <span className="text-[9px] font-mono text-red-700 bg-red-100 px-1 py-0.5 rounded">
                    {secondDriverLicense}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleRemoveSecondDriver}
                  className="text-red-400 hover:text-red-600 transition-colors cursor-pointer ml-0.5"
                  title="Remove second driver"
                >
                  <X size={12} />
                </button>
              </div>
            )}
          </div>
        )}

      {!clientSearchQuery && typeFilteredClients.length > 8 && (
        <p className="text-[11px] text-text-muted">
          Showing latest 8 {isB2BMode ? "companies" : "customers"}. Use the search bar above to quickly find any other {isB2BMode ? "company" : "customer"}.
        </p>
      )}

      {filteredClients.length === 0 ? (
        <div className="text-center py-8 border-2 border-dashed border-border rounded-xl bg-gray-50/50">
          {isB2BMode ? (
            <Building2 size={32} className="text-gray-300 mx-auto mb-2" />
          ) : (
            <User size={32} className="text-gray-300 mx-auto mb-2" />
          )}
          <p className="text-xs font-semibold text-text-primary">
            {isB2BMode ? "No companies found (لا توجد شركات مسجلة)" : "No customers found"}
          </p>
          <p className="text-[11px] text-text-muted mt-0.5">
            {isB2BMode
              ? 'Click "+ New Company" to add a company with just the company name.'
              : 'Click "+ New Client" to register the customer right away.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {filteredClients.map((client, idx) => {
            const isSelected = selectedClient === client._id;
            const isCorpCard = client.customerType === "B2B" || client.clientType === "Corporate" || Boolean(client.companyName);
            const avatarColors = [
              "bg-rose-100 text-rose-700",
              "bg-emerald-100 text-emerald-700",
              "bg-blue-100 text-blue-700",
              "bg-purple-100 text-purple-700",
              "bg-teal-100 text-teal-700",
              "bg-blue-100 text-blue-700",
              "bg-pink-100 text-pink-700",
              "bg-indigo-100 text-indigo-700",
              "bg-lime-100 text-lime-700",
              "bg-fuchsia-100 text-fuchsia-700",
            ];
            const seedStr = `${client.companyName || client.name || ""}-${client._id || idx}`;
            let hash = 0;
            for (let i = 0; i < seedStr.length; i++) hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
            const circleColor = avatarColors[hash % avatarColors.length];
            return (
              <div
                key={client._id}
                onClick={() => setSelectedClient(isSelected ? null : client._id)}
                className={`bg-card rounded-xl border p-3 flex items-center justify-between transition-all cursor-pointer group card-hover ${
                  isSelected 
                    ? "border-brand bg-brand-light/20 ring-2 ring-brand/30 shadow-xs"
                    : "border-border shadow-2xs hover:border-gray-300"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${circleColor}`}>
                    {isCorpCard ? (
                      <Building2 size={14} />
                    ) : (
                      client.name?.charAt(0)?.toUpperCase() || "C"
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-text-primary leading-snug truncate">
                      {client.companyName || client.name}
                    </h3>
                    <p className="text-[11px] text-text-muted truncate">
                      {isDriver
                        ? (isCorpCard
                            ? "Corporate Account"
                            : (client.nationality ? `${client.clientType || "Client"} • ${client.nationality}` : (client.clientType || "Registered Client")))
                        : (client.phone && client.phone !== "N/A" ? client.phone : (client.trn ? `TRN: ${client.trn}` : "Corporate Account"))}
                    </p>
                    {(client.status === "Blacklisted" || client.docStatus === "expired" || (!isDriver && Number(client.openBalance || 0) > 0)) && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {client.status === "Blacklisted" && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">Blacklisted</span>
                        )}
                        {client.docStatus === "expired" && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">Expired Docs</span>
                        )}
                        {!isDriver && Number(client.openBalance || 0) > 0 && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-50 text-red-700">Due AED {Number(client.openBalance).toLocaleString()}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {canEditClientRecord(client) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditClientRecord(client);
                      }}
                      className="p-1 text-gray-400 hover:text-brand hover:bg-brand/10 rounded-md transition-colors cursor-pointer"
                      title="Edit details"
                    >
                      <Edit2 size={12} />
                    </button>
                  )}
                  {isSelected ? (
                    <span className="bg-brand text-white p-0.5 rounded-full shrink-0"><CheckCircle2 size={14} /></span>
                  ) : (
                    <div className="w-4 h-4 rounded-full border border-gray-300 group-hover:border-brand shrink-0" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
  };

  // Updates checkout/return time and re-calculates the rental duration & collection amount (24h blocks)
  const applyTimeChange = (prev: typeof rentalData, patch: Partial<typeof rentalData>) => {
    const next = { ...prev, ...patch };
    const days = calculateRentalDays(next.startDate, next.endDate, next.checkoutTime, next.checkinTime);
    const rate = Number(next.dailyRate) || 0;
    return {
      ...next,
      collectionAmount: rate > 0 ? Math.round(rate * days * 100) / 100 : next.collectionAmount,
    };
  };

  const renderRentalData = () => {
    const totalDays = calculateRentalDays(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime);

    const extraFees = Number(rentalData.babySeatFee || 0) + Number(rentalData.deliveryFee || 0);
    const totalCharges = Number(rentalData.collectionAmount || 0) + extraFees;
    const advancePaid = !isDriver ? Number(rentalData.advancePayment || 0) : 0;
    const remainingToCollect = Math.max(0, totalCharges - advancePaid);
    const depositTotal = Number(rentalData.depositAmount || 0);
    const grandTotal = remainingToCollect + depositTotal;

    return (
      <div className="space-y-4 animate-fade-in-up">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-text-primary">
            {contractType === "Delivery" 
              ? "Driver, Rental Period & Financial Terms" 
              : "Rental Period & Financial Terms"}
          </h2>
          <p className="text-[11px] text-text-muted">
            {contractType === "Delivery" 
              ? "Assign delivery driver, specify dates, locations, and pricing"
              : "Specify dates, locations, and pricing"}
          </p>
        </div>

        {/* Rental Plan & Customer Type Switchers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-gray-50/70 p-3 rounded-xl border border-gray-200/80">
          {/* Rental Type: Daily vs Monthly */}
          <div>
            <label className="text-xs font-bold text-text-primary block mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Calendar size={13} className="text-brand" />
                <span>Rental Type (نوع الإيجار)</span>
              </span>
              <span className="text-[11px] font-semibold text-brand">
                {rentalData.rentalType === "Monthly" ? "Monthly Plan (30+ Days)" : "Daily Rate"}
              </span>
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-lg border border-gray-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setRentalData(prev => ({ ...prev, rentalType: "Daily" }))}
                className={`py-1.5 px-3 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  rentalData.rentalType === "Daily"
                    ? "bg-brand text-white shadow-2xs"
                    : "text-text-secondary hover:text-text-primary hover:bg-gray-100"
                }`}
              >
                Daily / يومي
              </button>
              <button
                type="button"
                onClick={() => {
                  hasManuallyEditedDatesRef.current = true;
                  const monthEnd = addDaysToISODate(rentalData.startDate, 30);
                  setRentalData(prev => ({
                    ...prev,
                    rentalType: "Monthly",
                    endDate: monthEnd,
                    collectionAmount: Math.round(prev.dailyRate * 30 * 100) / 100
                  }));
                }}
                className={`py-1.5 px-3 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  rentalData.rentalType === "Monthly"
                    ? "bg-brand text-white shadow-2xs"
                    : "text-text-secondary hover:text-text-primary hover:bg-gray-100"
                }`}
              >
                Monthly / شهري
              </button>
            </div>
          </div>

          {/* Customer Type: B2C vs B2B */}
          <div>
            <label className="text-xs font-bold text-text-primary block mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <User size={13} className="text-brand" />
                <span>Customer Type (نوع العميل)</span>
              </span>
              <span className="text-[11px] font-semibold text-brand">
                {rentalData.customerType === "B2B" ? "Corporate Account" : "Individual (B2C)"}
              </span>
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-lg border border-gray-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setRentalData(prev => ({ ...prev, customerType: "B2C" }))}
                className={`py-1.5 px-3 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  rentalData.customerType === "B2C"
                    ? "bg-brand text-white shadow-2xs"
                    : "text-text-secondary hover:text-text-primary hover:bg-gray-100"
                }`}
              >
                B2C (Individual / فردي)
              </button>
              <button
                type="button"
                onClick={() => setRentalData(prev => ({ ...prev, customerType: "B2B" }))}
                className={`py-1.5 px-3 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  rentalData.customerType === "B2B"
                    ? "bg-brand text-white shadow-2xs"
                    : "text-text-secondary hover:text-text-primary hover:bg-gray-100"
                }`}
              >
                B2B (Corporate / شركات)
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. Dates & Drivers */}
          <div className="space-y-3 bg-gray-50/60 p-3.5 sm:p-4 rounded-xl border border-gray-100">
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Calendar size={16} className="text-brand" /> Dates &amp; Logistics (المواعيد واللوجستيات)
            </h3>

            <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
              {/* Start Date */}
              <div>
                <label className="text-xs font-semibold text-text-secondary flex items-center justify-between gap-1 mb-1 whitespace-nowrap">
                  <span className="truncate">Start Date</span>
                  <span className="text-[11px] text-text-muted font-normal shrink-0">(تاريخ البدء)</span>
                </label>
                <input 
                  type="date" 
                  value={rentalData.startDate} 
                  onChange={e => {
                    const newStart = e.target.value;
                    if (!newStart) return;
                    hasManuallyEditedDatesRef.current = true;

                    const prevDuration = calculateRentalDays(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime);

                    let resolvedEnd = rentalData.endDate;
                    if (newStart > rentalData.endDate) {
                      resolvedEnd = addDaysToISODate(newStart, prevDuration);
                    }

                    const days = calculateRentalDays(newStart, resolvedEnd, rentalData.checkoutTime, rentalData.checkinTime);
                    const rate = Number(rentalData.dailyRate) || 0;
                    setRentalData(prev => ({
                      ...prev,
                      startDate: newStart,
                      endDate: resolvedEnd,
                      collectionAmount: rate * days
                    }));
                  }} 
                  className="w-full p-2.5 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium" 
                />
              </div>

              {/* Checkout Time * (وقت الاستلام) */}
              <div>
                <label className="text-xs font-semibold text-text-secondary flex items-center justify-between gap-1 mb-1 whitespace-nowrap">
                  <span className="flex items-center gap-1 min-w-0">
                    <Clock size={13} className="text-brand shrink-0" />
                    <span className="truncate">Checkout Time</span>
                    <span className="text-red-500 shrink-0">*</span>
                  </span>
                  <span className="text-[11px] text-text-muted font-normal shrink-0">
                    (وقت الاستلام)
                  </span>
                </label>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Clock size={14} className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                    <input 
                      type="text" 
                      value={rentalData.checkoutTime} 
                      onChange={e => setRentalData(prev => applyTimeChange(prev, { checkoutTime: e.target.value }))} 
                      placeholder="e.g. 10:00 AM"
                      className="w-full p-2.5 pl-8 sm:pl-9 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium text-text-primary" 
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setRentalData(prev => applyTimeChange(prev, { checkoutTime: getCurrentFormattedTime() }))}
                    className="px-2.5 sm:px-3.5 py-2.5 bg-brand/10 hover:bg-brand/20 text-brand text-xs font-bold rounded-xl transition-all cursor-pointer shrink-0 border border-brand/20 flex items-center gap-1 shadow-2xs"
                    title="Set current time"
                  >
                    <Clock size={12} className="hidden sm:inline" />
                    <span>Now</span>
                  </button>
                </div>
              </div>

              {/* Expected End Date */}
              <div>
                <label className="text-xs font-semibold text-text-secondary flex items-center justify-between gap-1 mb-1 whitespace-nowrap">
                  <span className="truncate">Expected End Date</span>
                  <span className="text-[11px] text-text-muted font-normal shrink-0">(تاريخ الإرجاع المتوقع)</span>
                </label>
                <input 
                  type="date" 
                  min={rentalData.startDate}
                  value={rentalData.endDate} 
                  onChange={e => {
                    const newEnd = e.target.value;
                    if (!newEnd) return;
                    hasManuallyEditedDatesRef.current = true;
                    const validEnd = newEnd < rentalData.startDate ? rentalData.startDate : newEnd;
                    const days = calculateRentalDays(rentalData.startDate, validEnd, rentalData.checkoutTime, rentalData.checkinTime);
                    const rate = Number(rentalData.dailyRate) || 0;
                    setRentalData(prev => ({
                      ...prev,
                      endDate: validEnd,
                      collectionAmount: rate * days
                    }));
                  }} 
                  className="w-full p-2.5 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium" 
                />
              </div>

              {/* Expected Return Time (وقت الإرجاع المتوقع) */}
              <div>
                <label className="text-xs font-semibold text-text-secondary flex items-center justify-between gap-1 mb-1 whitespace-nowrap">
                  <span className="flex items-center gap-1 min-w-0">
                    <Clock size={13} className="text-brand shrink-0" />
                    <span className="truncate">Return Time</span>
                  </span>
                  <span className="text-[11px] text-text-muted font-normal shrink-0">
                    (وقت الإرجاع المتوقع)
                  </span>
                </label>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Clock size={14} className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                    <input 
                      type="text" 
                      value={rentalData.checkinTime} 
                      onChange={e => setRentalData(prev => applyTimeChange(prev, { checkinTime: e.target.value }))} 
                      placeholder={rentalData.checkoutTime || "e.g. 10:00 AM"}
                      className="w-full p-2.5 pl-8 sm:pl-9 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium text-text-primary" 
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setRentalData(prev => applyTimeChange(prev, { checkinTime: prev.checkoutTime || getCurrentFormattedTime() }))}
                    className="px-2.5 sm:px-3.5 py-2.5 bg-gray-100 hover:bg-gray-200 text-text-primary text-xs font-bold rounded-xl transition-all cursor-pointer shrink-0 border border-border flex items-center gap-1 shadow-2xs"
                    title="Same as checkout time"
                  >
                    <span>Same</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Rental Duration, Editable Days & Order Helper */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
              <span className="text-text-muted">
                Rental Duration (مدة الإيجار):{" "}
                <strong className="text-brand font-bold">
                  {formatRentalDuration(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime)}
                </strong>
              </span>
              <RentalDaysControl
                days={totalDays}
                onChange={(nextDays) => {
                  hasManuallyEditedDatesRef.current = true;
                  const nextEnd = computeEndDateForRentalDays(rentalData.startDate, nextDays, rentalData.checkoutTime, rentalData.checkinTime);
                  const actualDays = calculateRentalDays(rentalData.startDate, nextEnd, rentalData.checkoutTime, rentalData.checkinTime);
                  const rate = Number(rentalData.dailyRate) || 0;
                  setRentalData(prev => ({
                    ...prev,
                    rentalType: actualDays >= 30 ? "Monthly" : "Daily",
                    endDate: nextEnd,
                    collectionAmount: rate > 0 ? Math.round(rate * actualDays * 100) / 100 : prev.collectionAmount,
                  }));
                }}
              />
              {rentalData.startDate > rentalData.endDate && (
                <span className="text-red-600 font-bold flex items-center gap-1 animate-pulse">
                  <AlertCircle size={13} />
                  <span>Expected End Date cannot be before Start Date</span>
                </span>
              )}
            </div>

            {/* Conflict Alert Banner if selected vehicle is booked for these dates & times */}
            {(() => {
              const selectedUnit = units.find(u => u._id === selectedVehicle);
              const conflict = selectedUnit ? getUnitConflict(selectedUnit, rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime) : null;
              if (!conflict || conflict.reason !== "Booked") return null;
              const conflictStart = formatDateWords(conflict.startDate);
              const conflictEnd = formatDateWords(conflict.endDate);
              const returnHour = conflict.returnTime || "10:00 AM";

              const isTurnoverConflict = formatDateToInput(rentalData.startDate) === formatDateToInput(conflict.endDate);

              return (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 sm:p-3.5 flex items-start gap-2.5 text-xs text-red-700 animate-fade-in shadow-2xs">
                  <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-600" />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-red-800 text-xs">
                      <span>Date &amp; Time Conflict Detected</span>
                      <span className="text-[11px] font-normal text-red-600 bg-red-100 px-1.5 py-0.5 rounded">
                        تعارض في المواعيد
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-red-700 leading-relaxed">
                      This car (<strong className="font-semibold">{selectedUnit.make} {selectedUnit.model} - {selectedUnit.plate}</strong>) is already booked from <span className="font-semibold underline">{conflictStart}</span> until <span className="font-semibold underline">{conflictEnd}</span> at <span className="font-semibold underline">{returnHour}</span>.
                      {isTurnoverConflict ? (
                        <> Please select a <strong>Checkout Time (وقت الاستلام)</strong> after <strong>{returnHour}</strong> or choose another car.</>
                      ) : (
                        <> Please choose different dates or select another car.</>
                      )}
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Driver assignment — only for Delivery contracts */}
            {contractType === "Delivery" && (
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1">
                  Assign Delivery Driver (سائق تسليم السيارة للعميل) <span className="text-red-500">*</span>
                </label>
                <select
                  value={rentalData.deliveryDriverId}
                  disabled={isDriver}
                  onChange={e => setRentalData({...rentalData, deliveryDriverId: e.target.value, driverId: e.target.value})}
                  className={`w-full p-2.5 rounded-xl border border-border text-sm outline-none ${
                    isDriver
                      ? "bg-gray-100/90 text-gray-800 font-semibold cursor-not-allowed select-none"
                      : "bg-white focus:ring-2 focus:ring-brand/20 focus:border-brand cursor-pointer"
                  }`}
                >
                  <option value="">-- Select Delivery Driver --</option>
                  {drivers.map(d => (
                    <option key={d._id || d.userId} value={d._id || d.userId}>
                      {d.name} {d.phone ? `(${d.phone})` : ""}
                    </option>
                  ))}
                  {isDriver && resolvedDriverId && !drivers.some(d => String(d._id || d.userId) === String(resolvedDriverId)) && (
                    <option value={resolvedDriverId}>
                      {session?.user?.name || "Driver (You)"}
                    </option>
                  )}
                </select>
                <p className="text-[11px] text-text-muted mt-1">
                  {isDriver
                    ? "Assigned to you automatically. The driver will go to the client, register them, and deliver the car."
                    : `The driver will go to the client, register them, and deliver the car at ${rentalData.checkoutTime || "10:00 AM"}.`}
                </p>
              </div>
            )}


            <div className="pt-2">
              <label className="text-xs font-semibold text-text-secondary block mb-1 flex items-center gap-1">
                <MapPin size={13} className="text-emerald-600" /> 
                {contractType === "Delivery" ? "Delivery Location (مكان التسليم)" : isDriver ? "Handover Location (مكان التسليم)" : "Pickup Location (مكان الاستلام)"}
              </label>
              <input 
                type="text" 
                value={rentalData.pickupLocation} 
                onChange={e => setRentalData({...rentalData, pickupLocation: e.target.value})} 
                placeholder={contractType === "Delivery" ? "e.g. Client's address, Hotel..." : "e.g. Main Office"}
                className="w-full p-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none" 
              />
            </div>

            {isDriver ? (
              <>
                {/* Handover Mileage (Driver) */}
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                      <Gauge size={13} className="text-brand shrink-0" />
                      <span>Handover Mileage (عداد الكيلومترات عند التسليم)</span>
                      <span className="text-red-500">*</span>
                    </label>
                    {selectedVehicle && (
                      <span className="text-[10px] text-text-muted bg-gray-100 px-2 py-0.5 rounded font-medium">
                        Fleet: {(units.find(u => u._id === selectedVehicle)?.mileage || 0).toLocaleString()} km
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Gauge size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
                    <input
                      type="number"
                      min={0}
                      value={rentalData.checkoutMileage === 0 ? "" : rentalData.checkoutMileage}
                      onChange={(e) => setRentalData({ ...rentalData, checkoutMileage: Number(e.target.value) })}
                      placeholder={String(units.find(u => u._id === selectedVehicle)?.mileage || 0)}
                      className="w-full pl-9 pr-12 py-2.5 bg-white border border-border rounded-xl text-xs font-semibold text-text-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-text-muted">KM</span>
                  </div>
                  <p className="text-[10px] text-text-muted mt-1">Current vehicle odometer reading recorded at handover to client.</p>
                </div>

                {/* Handover Fuel Level (Driver) */}
                <div className="pt-2">
                  <FuelLevelSelector
                    value={rentalData.checkoutFuelLevel}
                    onChange={(val) => setRentalData({ ...rentalData, checkoutFuelLevel: val })}
                    label="Handover Fuel Level (مستوى الوقود عند التسليم)"
                  />
                </div>
              </>
            ) : (
              /* Vehicle Mileage Reference */
              <div className="pt-2 border-t border-gray-200/70">
                <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-text-muted">
                  <span className="flex items-center gap-1.5 font-medium text-text-secondary">
                    <Gauge size={14} className="text-brand" />
                    <span>Vehicle Current Mileage:</span>
                    <strong className="text-text-primary">
                      {selectedVehicle ? (units.find(u => u._id === selectedVehicle)?.mileage || 0).toLocaleString() : 0} km
                    </strong>
                  </span>
                  <span className="text-[11px] text-brand font-semibold">
                    Handover Odometer &amp; Fuel Level are recorded at vehicle delivery
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* 2. Rates & Deposit */}
          <div className="space-y-4 bg-gray-50/60 p-5 rounded-2xl border border-gray-100">
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <DollarSign size={16} className="text-brand" /> Collection Amount &amp; Deposit
            </h3>

            <div className={`grid grid-cols-1 ${!isDriver ? "sm:grid-cols-4" : "sm:grid-cols-3"} gap-2.5 sm:gap-3`}>
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1 truncate" title="Daily Rate">
                  Daily Rate
                </label>
                <div className="relative">
                  <input 
                    type="number" 
                    value={rentalData.dailyRate === 0 ? "" : rentalData.dailyRate} 
                    onChange={e => {
                      const val = Number(e.target.value);
                      setRentalData(prev => ({ 
                        ...prev, 
                        dailyRate: val,
                        collectionAmount: totalDays > 0 ? Math.round(val * totalDays * 100) / 100 : val
                      }));
                    }} 
                    placeholder="e.g. 50"
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-bold text-text-primary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                  />
                </div>
                <span className="text-[11px] text-text-muted mt-0.5 block truncate">
                  {selectedVehicle ? `Base vehicle rate (/day)` : "Daily rental rate"}
                </span>
              </div>

              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1 truncate" title="Collection Amount">
                  Collection Amount <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input 
                    type="number" 
                    value={rentalData.collectionAmount === 0 ? "" : rentalData.collectionAmount} 
                    onChange={e => {
                      const val = Number(e.target.value);
                      setRentalData(prev => ({ 
                        ...prev, 
                        collectionAmount: val,
                        dailyRate: totalDays > 0 && val > 0 ? Math.round((val / totalDays) * 100) / 100 : prev.dailyRate
                      }));
                    }} 
                    placeholder="e.g. 350"
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-bold text-text-primary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                  />
                </div>
                <span className="text-[11px] text-text-muted mt-0.5 block truncate">
                  Calculated: {rentalData.dailyRate || 0} × {totalDays}d (editable)
                </span>
              </div>

              {/* Advance Payment — ONLY for Admin (Shop & Delivery contracts) */}
              {!isDriver && (
                <div>
                  <label className="text-xs font-semibold text-emerald-800 block mb-1 truncate" title="Advance">
                    Advance
                  </label>
                  <div className="relative">
                    <input 
                      type="number" 
                      value={rentalData.advancePayment === 0 ? "" : rentalData.advancePayment} 
                      onChange={e => {
                        const val = Number(e.target.value);
                        const extraFees = Number(rentalData.babySeatFee || 0) + Number(rentalData.deliveryFee || 0);
                        const totalRent = Number(rentalData.collectionAmount || 0) + extraFees;
                        setRentalData(prev => ({ 
                          ...prev, 
                          advancePayment: val,
                          paymentStatus: val >= totalRent ? "Paid" : (val > 0 ? "Partial" : "Pending")
                        }));
                      }} 
                      placeholder="0"
                      className="w-full px-3 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-600 outline-none font-bold text-emerald-950 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                    />
                  </div>
                  <span className="text-[11px] text-emerald-700/80 mt-0.5 block truncate">
                    Paid upfront now
                  </span>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1 truncate" title="Deposit Amount">
                  Deposit Amount
                </label>
                <div className="relative">
                  <input 
                    type="number" 
                    value={rentalData.depositAmount === 0 ? "" : rentalData.depositAmount} 
                    onChange={e => {
                      const val = Number(e.target.value);
                      setRentalData(prev => ({ ...prev, depositAmount: val }));
                    }} 
                    placeholder="0"
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-bold text-text-primary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                  />
                </div>
                <span className="text-[11px] text-text-muted mt-0.5 block truncate">
                  {contractType === "Delivery" 
                    ? "Driver collects upon car delivery" 
                    : "Collected at shop counter"}
                </span>
              </div>
            </div>

            {/* Total Handover Collection Card */}
            <div className="bg-brand/5 p-4 rounded-2xl border border-brand/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary block">
                  Remaining to Collect on Handover
                </span>
                <p className="text-xs text-text-muted mt-0.5">
                  Total Charges: AED {totalCharges}
                  {advancePaid > 0 ? ` - Prepaid Advance: AED ${advancePaid}` : ""}
                  {rentalData.deliveryFee > 0 ? ` (inc. Delivery AED ${rentalData.deliveryFee})` : ""}
                  {rentalData.babySeatFee > 0 ? ` (inc. Baby Seat AED ${rentalData.babySeatFee})` : ""}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <span className="text-2xl font-black text-brand">
                  AED {remainingToCollect}
                </span>
                {advancePaid > 0 && (
                  <span className="text-xs font-bold text-emerald-700 block">
                    ✓ Prepaid Advance: AED {advancePaid}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1">Daily KM Limit</label>
                <input 
                  type="number" 
                  value={rentalData.dailyKmLimit} 
                  onChange={e => {
                    hasManuallyEditedKmRef.current = true;
                    setRentalData({...rentalData, dailyKmLimit: Number(e.target.value)});
                  }} 
                  placeholder="0 = Unlimited"
                  className="w-full p-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none" 
                />
                <span className="text-[10px] text-text-muted mt-0.5 block">From car info (0 = Unlimited)</span>
              </div>
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1">Price per Extra KM</label>
                <input 
                  type="number" 
                  value={rentalData.pricePerExtraKm} 
                  onChange={e => {
                    hasManuallyEditedKmRef.current = true;
                    setRentalData({...rentalData, pricePerExtraKm: Number(e.target.value)});
                  }} 
                  placeholder="0"
                  className="w-full p-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none" 
                />
                <span className="text-[10px] text-text-muted mt-0.5 block">From car info (AED / extra km)</span>
              </div>
            </div>

            {/* Extra Fees Grid (Baby Seat Fee & Delivery Charge) */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1">Baby Seat Fee</label>
                <input 
                  type="number" 
                  value={rentalData.babySeatFee === 0 ? "" : rentalData.babySeatFee} 
                  onChange={e => setRentalData({...rentalData, babySeatFee: Number(e.target.value)})} 
                  placeholder="0"
                  className="w-full p-2.5 rounded-xl border border-border bg-white text-sm outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand" 
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1">Delivery Charge</label>
                <input 
                  type="number" 
                  value={rentalData.deliveryFee === 0 ? "" : rentalData.deliveryFee} 
                  onChange={e => setRentalData({...rentalData, deliveryFee: Number(e.target.value)})} 
                  placeholder="0"
                  className="w-full p-2.5 rounded-xl border border-border bg-white text-sm outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand" 
                />
              </div>
            </div>

            {/* Payment Method (Supports 1, 2, or 3 Methods with optional Split) */}
            <div className="pt-2 border-t border-gray-200/70">
              <PaymentMethodSelector
                value={rentalData.paymentMethod}
                onChange={(val) => setRentalData({ ...rentalData, paymentMethod: val })}
                totalAmount={grandTotal}
                totalLabel="Total to Collect (Collection + Deposit)"
                label="Payment Method / طريقة الدفع"
              />
            </div>

            {/* Mandatory Checkbox: Confirm Get All Money & Proof (Drivers) */}
            {isDriver && (
              <div className="p-4 bg-blue-50/80 rounded-2xl border border-blue-200 space-y-3 shadow-2xs">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isMoneyConfirmed}
                    onChange={(e) => setIsMoneyConfirmed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-blue-300 text-brand focus:ring-brand cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-blue-950 block">
                      Confirm Get All Money (تأكيد استلام كامل المبلغ) *
                    </span>
                    <span className="text-[11px] text-blue-800 mt-0.5 block leading-relaxed">
                      I certify that all required money (Rental Collection of AED {remainingToCollect.toLocaleString()} + Deposit of AED {depositTotal.toLocaleString()} = Total AED {grandTotal.toLocaleString()}) has been received from the customer.
                    </span>
                  </div>
                </label>

                {/* Money Photo Proof Upload */}
                <div className="pt-3 border-t border-blue-200/80">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5">
                      <Banknote size={14} className="text-blue-800" />
                      <span className="text-xs font-bold text-blue-950">
                        Money / Payment Proof (صورة استلام المبلغ)
                      </span>
                      {moneyPhotos.length > 0 && (
                        <span className="bg-blue-200 text-blue-900 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                          {moneyPhotos.length} {moneyPhotos.length === 1 ? "photo" : "photos"}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* Direct Camera Button */}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-blue-100/60 text-blue-900 text-xs font-semibold rounded-lg border border-blue-300 shadow-2xs cursor-pointer transition-all active:scale-95">
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onClick={(e) => { e.currentTarget.value = ""; }}
                          onChange={handleMoneyPhotoUpload}
                          disabled={isUploadingMoneyPhoto}
                        />
                        <Camera size={13} className="text-blue-800" />
                        <span>Camera</span>
                      </label>

                      {/* Upload Gallery Button */}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-blue-100/60 text-blue-900 text-xs font-semibold rounded-lg border border-blue-300 shadow-2xs cursor-pointer transition-all active:scale-95">
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onClick={(e) => { e.currentTarget.value = ""; }}
                          onChange={handleMoneyPhotoUpload}
                          disabled={isUploadingMoneyPhoto}
                        />
                        <ImageIcon size={13} className="text-blue-800" />
                        <span>Gallery</span>
                      </label>
                    </div>
                  </div>

                  {/* Uploading indicator */}
                  {isUploadingMoneyPhoto && (
                    <div className="flex items-center gap-2 p-2 bg-blue-100/60 rounded-lg text-blue-900 text-xs mb-2">
                      <Loader2 size={14} className="animate-spin text-blue-800" />
                      <span>Uploading money proof photo...</span>
                    </div>
                  )}

                  {/* Photo thumbnails grid */}
                  {moneyPhotos.length > 0 && (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 pt-1">
                      {moneyPhotos.map((url, idx) => (
                        <div
                          key={idx}
                          className="relative group aspect-square rounded-lg overflow-hidden border border-blue-300 bg-white shadow-2xs"
                        >
                          <img
                            src={url}
                            alt={`Money photo ${idx + 1}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveMoneyPhoto(idx)}
                            className="absolute top-1 right-1 p-1 bg-red-600/90 hover:bg-red-700 text-white rounded-md shadow-xs opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                            title="Delete photo"
                          >
                            <Trash2 size={11} />
                          </button>
                          <span className="absolute bottom-1 left-1 text-[8px] font-bold text-white bg-black/60 px-1 py-0.2 rounded backdrop-blur-xs">
                            #{idx + 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}


            <div>
              <label className="text-xs font-semibold text-text-secondary block mb-1">
                {contractType === "Delivery" ? "Driver Instructions / Remarks (تعليمات للسائق)" : "Notes / ملاحظات"}
              </label>
              <textarea 
                rows={2}
                value={rentalData.notes} 
                onChange={e => setRentalData({...rentalData, notes: e.target.value})} 
                placeholder={contractType === "Delivery" 
                  ? "Special instructions for driver (e.g. handover details, client preferences)..."
                  : "Any notes about this rental..."}
                className="w-full p-2.5 rounded-xl border border-border bg-white text-xs outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand resize-none" 
              />
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderReview = () => {
    const totalDays = calculateRentalDays(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime);

    const clientObj = contractType !== "Personalized" ? clients.find(c => c._id === selectedClient) : null;
    const vehicleObj = units.find(u => u._id === selectedVehicle);
    const deliveryDriverObj = contractType === "Delivery" 
      ? drivers.find(d => d._id === rentalData.deliveryDriverId || d.userId === rentalData.deliveryDriverId)
      : null;

    return (
      <div className="space-y-4 sm:space-y-6 animate-fade-in-up">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-text-primary">
            {isEditMode 
              ? "Review & Save Contract Changes" 
              : contractType === "Personalized"
                ? "Review & Confirm Personalized Booking"
                : `Review Booking & ${contractType === "Delivery" ? "Dispatch" : "Create"}`}
          </h2>
          <p className="text-xs text-text-muted mt-0.5">
            {isEditMode
              ? "Confirm agreement details, updated terms, photos, and signatures before saving."
              : contractType === "Personalized"
                ? "Confirm personalized booking details. The vehicle will be reserved immediately in fleet without photos or customer registration."
                : contractType === "Delivery" 
                  ? "Confirm details and dispatch delivery to the driver. Driver will register the client on-site."
                  : "Confirm agreement details for this shop contract. The car is ready for the client."}
          </p>
        </div>

        <div className="bg-gray-50/70 rounded-xl sm:rounded-2xl p-3 sm:p-5 md:p-6 border border-border space-y-3.5 sm:space-y-5">
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${contractType === "Delivery" || contractType === "Personalized" ? "lg:grid-cols-3" : "lg:grid-cols-4"} gap-2.5 sm:gap-4`}>
            {/* Customer / Company — for Shop or whenever a client is selected */}
            {(contractType === "Shop" || (selectedClient && contractType !== "Personalized")) && (
              <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-2xs">
                <div className="flex items-center justify-between gap-2 mb-0.5 sm:mb-1">
                  <span className="text-text-muted text-[11px] sm:text-xs block">
                    {rentalData.customerType === "B2B" ? "Company (الشركة)" : "Customer"}
                  </span>
                  {clientObj && canEditClientRecord(clientObj) && (
                    <button
                      type="button"
                      onClick={() => openEditClientRecord(clientObj)}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-brand hover:underline cursor-pointer"
                      title="Edit details before creating contract"
                    >
                      <Edit2 size={10} />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
                <strong className="text-text-primary text-sm font-bold block truncate">
                  {clientObj?.companyName || clientObj?.name || (editingContract?.clientId?.name) || "N/A"}
                </strong>
                {!isDriver && (clientObj?.phone || editingContract?.clientId?.phone) && (
                  <span className="text-xs text-text-muted block truncate">{clientObj?.phone || editingContract?.clientId?.phone}</span>
                )}
              </div>
            )}

            {/* Personalized — show Receiver Name & Client info */}
            {contractType === "Personalized" && (
              <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-purple-200/80 shadow-2xs bg-purple-50/30">
                <span className="text-purple-700 text-xs font-bold block mb-1 flex items-center justify-between flex-wrap gap-1">
                  <span>Car Receiver (مستلم السيارة)</span>
                  {selectedClient && (
                    <span className="text-[10px] bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded font-semibold">
                      Registered Client
                    </span>
                  )}
                </span>
                <strong className="text-text-primary text-sm font-bold block truncate">
                  {personName || (editingContract?.personalizedPersonName) || "Personal Use"}
                </strong>
                <span className="text-xs text-text-muted block truncate">
                  {!isDriver && selectedClient && clients.find(c => c._id === selectedClient)?.phone
                    ? clients.find(c => c._id === selectedClient)?.phone
                    : "Personalized Booking (حجز مخصص)"}
                </span>
              </div>
            )}

            {/* Second Driver — if added */}
            {contractType === "Shop" && additionalDriver.name && (
              <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-brand/20 shadow-2xs bg-brand/5">
                <span className="text-brand text-xs font-semibold block mb-1 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-brand text-white text-[9px] font-black flex items-center justify-center">2</span>
                  <span>Second Driver</span>
                </span>
                <strong className="text-text-primary text-sm font-bold block truncate">{additionalDriver.name}</strong>
                <span className="text-xs text-text-muted block truncate">
                  {!isDriver && additionalDriver.phone ? `${additionalDriver.phone} • ` : ""}Lic: {additionalDriver.license || "N/A"}
                </span>
              </div>
            )}

            {/* For Delivery without selected client — show "Client TBD" */}
            {contractType === "Delivery" && !selectedClient && (
              <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-blue-200/50 shadow-2xs bg-blue-50/30">
                <span className="text-text-muted text-[11px] sm:text-xs block mb-0.5 sm:mb-1">Customer</span>
                <strong className="text-blue-800 text-sm font-bold block">To be registered by driver</strong>
                <span className="text-xs text-blue-600 block">Driver will collect client info on-site</span>
              </div>
            )}

            <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-text-muted text-[11px] sm:text-xs block mb-0.5 sm:mb-1">Vehicle</span>
              <strong className="text-text-primary text-sm font-bold block truncate">
                {vehicleObj ? `${vehicleObj.make} ${vehicleObj.model}` : "N/A"}
              </strong>
              <span className="text-xs text-text-muted font-mono block">{vehicleObj?.plate || ""}</span>
            </div>

            {/* Driver — only for Delivery */}
            {contractType === "Delivery" && (
              <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-2xs">
                <span className="text-text-muted text-[11px] sm:text-xs block mb-0.5 sm:mb-1">Assigned Driver</span>
                <strong className="text-text-primary text-sm font-bold block truncate">
                  {deliveryDriverObj ? deliveryDriverObj.name : "No driver"}
                </strong>
                <span className="text-xs text-text-muted block truncate">
                  {deliveryDriverObj ? (deliveryDriverObj.email || deliveryDriverObj.phone || "Assigned Driver") : ""}
                </span>
              </div>
            )}

            <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-text-muted text-[11px] sm:text-xs block mb-0.5 sm:mb-1">
                {contractType === "Delivery" ? "Delivery Location" : "Pickup Location"}
              </span>
              <strong className="text-text-primary text-xs font-bold block truncate" title={rentalData.pickupLocation}>
                {rentalData.pickupLocation || "Main Office"}
              </strong>
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-gray-100 shadow-2xs">
            <div className="space-y-1 sm:space-y-2 text-xs">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1.5 border-b border-gray-100">
                <span className="text-text-muted font-medium">Rental Period:</span>
                <span className="font-semibold text-text-primary text-xs sm:text-right break-words">
                  {rentalData.startDate} to {rentalData.endDate} <span className="text-text-muted font-normal">(Expected, {formatRentalDuration(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime)})</span>
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1.5 sm:gap-2 py-2 sm:py-1.5 border-b border-gray-100">
                <span className="text-text-muted font-medium">Rental &amp; Customer Type:</span>
                <span className="font-semibold text-text-primary flex flex-wrap items-center gap-1.5">
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    rentalData.rentalType === "Monthly" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-800"
                  }`}>
                    {rentalData.rentalType}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    rentalData.customerType === "B2B" ? "bg-blue-100 text-blue-800" : "bg-gray-100 text-gray-800"
                  }`}>
                    {rentalData.customerType}
                  </span>
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1.5 border-b border-gray-100">
                <span className="text-text-muted font-medium">
                  {contractType === "Delivery" ? "Scheduled Delivery Time:" : "Checkout Time:"}
                </span>
                <span className="font-bold text-brand">{rentalData.checkoutTime}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1.5 border-b border-gray-100">
                <span className="text-text-muted font-medium">Rental Collection Amount:</span>
                <span className="font-bold text-text-primary flex flex-wrap items-center gap-1">
                  <span>AED {rentalData.collectionAmount}</span>
                  <span className="text-text-muted font-normal text-[11px]">(~AED {rentalData.dailyRate}/day)</span>
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1.5 border-b border-gray-100">
                <span className="text-text-muted font-medium">Initial Fuel &amp; Odometer:</span>
                <span className="font-bold text-text-primary flex flex-wrap items-center gap-1.5">
                  <span className="text-emerald-600 font-bold">{rentalData.checkoutFuelLevel || 100}% Fuel</span>
                  {rentalData.checkoutMileage > 0 && (
                    <span className="text-gray-500 font-normal">({rentalData.checkoutMileage.toLocaleString()} km)</span>
                  )}
                </span>
              </div>
              {rentalData.deliveryFee > 0 && (
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1.5 border-b border-gray-100">
                  <span className="text-text-muted font-medium">Delivery Fee:</span>
                  <span className="font-semibold text-text-primary">AED {rentalData.deliveryFee}</span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1.5 border-b border-gray-100">
                <span className="text-text-muted font-medium">Expected Deposit:</span>
                <span className="font-bold text-emerald-600 flex flex-wrap items-center gap-1">
                  <span>AED {rentalData.depositAmount}</span>
                  <span className="text-xs text-text-muted font-normal">
                    {contractType === "Delivery" ? "(Collected by driver)" : "(Collected at shop)"}
                  </span>
                </span>
              </div>
              {Number(rentalData.advancePayment || 0) > 0 && (
                <div className="flex justify-between py-2 border-b border-gray-100 bg-emerald-50/50 px-2.5 rounded-lg items-center">
                  <span className="text-emerald-800 font-bold text-xs">Prepaid Advance:</span>
                  <span className="font-black text-emerald-700 text-xs">- AED {rentalData.advancePayment}</span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-2.5 border-b border-gray-100 bg-brand/5 px-3 rounded-xl gap-2 sm:gap-4">
                <div className="min-w-0">
                  <span className="font-bold text-brand block text-xs sm:text-sm">
                    {Number(rentalData.advancePayment || 0) > 0 
                      ? "Remaining Handover Collection:" 
                      : "Total Handover Collection:"}
                  </span>
                  <span className="text-[11px] text-text-muted block">
                    {Number(rentalData.advancePayment || 0) > 0 
                      ? `Total AED ${Number(rentalData.collectionAmount || 0) + Number(rentalData.deliveryFee || 0)} - Advance AED ${rentalData.advancePayment}`
                      : `Collection Price ${rentalData.deliveryFee > 0 ? "+ Delivery" : ""}`}
                  </span>
                </div>
                <span className="text-base sm:text-lg font-black text-brand shrink-0">
                  AED {Math.max(0, (Number(rentalData.collectionAmount || 0) + Number(rentalData.deliveryFee || 0)) - Number(rentalData.advancePayment || 0))}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start sm:items-center py-2 border-b border-gray-100 gap-1.5 sm:gap-2">
                <span className="text-text-muted font-medium">Payment Method &amp; Status:</span>
                <span className="font-semibold text-text-primary flex flex-wrap items-center gap-1.5">
                  {rentalData.paymentMethod.includes("Crypto") && <Coins size={14} className="text-blue-600" />}
                  {rentalData.paymentMethod.includes("Card") && <CreditCard size={14} className="text-blue-600" />}
                  {rentalData.paymentMethod.includes("Cash") && <Banknote size={14} className="text-emerald-600" />}
                  <span>{rentalData.paymentMethod}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    rentalData.paymentStatus === "Paid" 
                      ? "bg-emerald-100 text-emerald-800" 
                      : rentalData.paymentStatus === "Partial" || Number(rentalData.advancePayment || 0) > 0
                      ? "bg-blue-100 text-blue-800"
                      : "bg-blue-100 text-blue-800"
                  }`}>
                    {rentalData.paymentStatus === "Paid" ? "Paid" : (Number(rentalData.advancePayment || 0) > 0 ? "Advance Paid (Partial)" : "Pending")}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Existing Inspection Photos in Edit Mode */}
          {isEditMode && Array.isArray(editingContract?.inspectionPhotos) && editingContract.inspectionPhotos.some(Boolean) && (
            <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-gray-100 shadow-2xs space-y-3">
              <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                <Camera size={14} className="text-brand" />
                Handover Vehicle Inspection ({editingContract.inspectionPhotos.filter(Boolean).length}/8 photos)
              </span>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {editingContract.inspectionPhotos.map((url: string, idx: number) => (
                  <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-border bg-gray-50 flex flex-col items-center justify-center text-center p-1">
                    {url ? (
                      <img src={url} alt={`Angle ${idx + 1}`} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[9px] text-text-muted font-medium leading-tight">#{idx + 1}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Money / Payment Proof in Review Step */}
          {moneyPhotos.length > 0 && (
            <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-gray-100 shadow-2xs space-y-3">
              <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                <Banknote size={14} className="text-blue-800" />
                Payment &amp; Money Proof ({moneyPhotos.length} {moneyPhotos.length === 1 ? "photo" : "photos"})
              </span>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {moneyPhotos.map((url: string, idx: number) => (
                  <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-blue-300 bg-gray-50">
                    <img src={url} alt={`Money proof ${idx + 1}`} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Customer Digital Signature Canvas (Drivers Only on direct handover) */}
          {isDriver && (
            <div id="customer-signature-box" className="bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-gray-100 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs sm:text-sm font-bold text-text-primary flex items-center gap-1.5">
                  <PenTool size={16} className="text-brand shrink-0" />
                  <span>Customer Signature (توقيع العميل)</span>
                  <span className="text-red-500 font-bold">*</span>
                </label>
                {(signatureData || (isEditMode && editingContract?.customerSignature)) && (
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="text-xs text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-2.5 py-1.5 rounded-lg flex items-center gap-1 font-semibold cursor-pointer transition-colors"
                  >
                    <RotateCcw size={12} />
                    <span>Clear (مسح التوقيع)</span>
                  </button>
                )}
              </div>
              <p className="text-xs text-text-muted">
                يرجى تسليم الهاتف أو الجهاز للعميل للتوقيع باليد أو القلم قبل إتمام العقد (Client signature on handover)
              </p>

              <div className="relative border-2 border-dashed border-gray-300 rounded-xl sm:rounded-2xl bg-white overflow-hidden shadow-inner touch-none">
                <canvas
                  ref={canvasRef}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="w-full h-44 sm:h-56 cursor-crosshair bg-white block select-none"
                />
                {!signatureData && !isDrawing && (!isEditMode || !editingContract?.customerSignature) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-gray-400 p-2 text-center space-y-1 select-none">
                    <PenTool size={24} className="opacity-40 text-brand" />
                    <span className="text-xs sm:text-sm font-semibold text-gray-500">Please draw customer signature here</span>
                    <span className="text-[11px] sm:text-xs text-gray-400 font-medium" dir="rtl">يرجى توقيع العميل هنا باليد أو القلم</span>
                  </div>
                )}
                <div className="absolute bottom-2 left-3 right-3 pointer-events-none flex items-center justify-between border-t border-dashed border-gray-200 pt-1 text-[9px] sm:text-[10px] text-gray-400 uppercase tracking-widest font-semibold select-none">
                  <span>Customer Signature</span>
                  <span>توقيع العميل</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-text-muted text-[11px] sm:text-xs">Touch screen or drag finger/stylus to sign.</span>
                {(signatureData || (isEditMode && editingContract?.customerSignature)) ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg w-full sm:w-auto justify-center">
                    <CheckCircle2 size={13} className="text-emerald-600" /> Signature Captured (تم التوقيع بنجاح)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg w-full sm:w-auto justify-center">
                    <AlertCircle size={13} className="text-red-600" /> Required (إلزامي)
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderInspectionPhotos = () => (
    <div className="space-y-4 sm:space-y-5 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-text-primary flex items-center gap-2">
            <Camera size={16} className="text-brand" />
            <span>
              Step {isDriver ? 2 : 4}:{" "}
              {isEditMode
                ? "Edit Handover Inspection Photos (تعديل صور فحص السيارة عند التسليم)"
                : isDriver
                  ? "Handover Inspection Photos (صور فحص السيارة عند التسليم)"
                  : "Pre-Handover Vehicle Inspection Photos"}
            </span>
          </h2>
          <p className="text-[11px] sm:text-xs text-text-muted mt-0.5">
            {isEditMode
              ? "View, replace, add, or remove any of the vehicle handover inspection photos recorded for this contract."
              : isDriver
                ? "Capture vehicle inspection photos to document condition before handover (optional)"
                : "Take or upload vehicle inspection photos to document condition before client handover"}
          </p>
        </div>
      </div>

      {/* Fuel Level at Checkout (drivers set it in Rental Data) */}
      {!isDriver && (
        <div className="bg-gray-50/60 p-4 rounded-xl border border-gray-100">
          <FuelLevelSelector
            value={rentalData.checkoutFuelLevel}
            onChange={(val) => setRentalData({ ...rentalData, checkoutFuelLevel: val })}
            label="Fuel Level Percentage (مستوى الوقود عند التسليم)"
          />
        </div>
      )}

      <VehicleInspectionPhotoCapture
        photos={inspectionPhotos}
        onChange={setInspectionPhotos}
        allowExtra={isDriver || isEditMode}
      />
    </div>
  );

  // ===================== PERSONALIZED BOOKING (DATES & LOGISTICS ONLY) =====================

  const renderPersonalizedData = () => {
    const selectedUnit = units.find(u => u._id === selectedVehicle);
    const selectedClientObj = clients.find(c => c._id === selectedClient);

    return (
      <div className="space-y-6 animate-fade-in-up">
        {/* Step Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-lg font-bold text-text-primary">
              Dates &amp; Details (المواعيد وتفاصيل الحجز)
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Set booking period and handover details for the selected client
            </p>
          </div>
          {selectedClientObj && (
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-brand/5 border border-brand/20">
              <User size={15} className="text-brand shrink-0" />
              <span className="text-xs font-bold text-text-primary">{selectedClientObj.name}</span>
              {!isDriver && selectedClientObj.phone && (
                <span className="text-[11px] text-text-muted font-normal font-mono">({selectedClientObj.phone})</span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Booking Dates & Timing */}
          <div className="space-y-4 bg-gray-50/60 p-5 rounded-2xl border border-gray-100">
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Calendar size={16} className="text-brand" />
              <span>Booking Dates (تواريخ الحجز)</span>
            </h3>

            <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
              {/* Start Date */}
              <div>
                <label className="text-xs font-semibold text-text-secondary flex items-center justify-between gap-1 mb-1 whitespace-nowrap">
                  <span className="truncate">Start Date</span>
                  <span className="text-[11px] text-text-muted font-normal shrink-0">(من تاريخ)</span>
                </label>
                <input
                  type="date"
                  value={rentalData.startDate}
                  onChange={(e) => {
                    const newStart = e.target.value;
                    if (!newStart) return;
                    hasManuallyEditedDatesRef.current = true;
                    const prevDuration = calculateRentalDays(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime);
                    let resolvedEnd = rentalData.endDate;
                    if (newStart > rentalData.endDate) {
                      resolvedEnd = addDaysToISODate(newStart, prevDuration);
                    }
                    setRentalData(prev => ({ ...prev, startDate: newStart, endDate: resolvedEnd }));
                  }}
                  className="w-full p-2.5 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium"
                />
              </div>

              {/* Checkout Time * (وقت الاستلام) */}
              <div>
                <label className="text-xs font-semibold text-text-secondary flex items-center justify-between gap-1 mb-1 whitespace-nowrap">
                  <span className="flex items-center gap-1 min-w-0">
                    <Clock size={13} className="text-brand shrink-0" />
                    <span className="truncate">Checkout Time</span>
                    <span className="text-red-500 shrink-0">*</span>
                  </span>
                  <span className="text-[11px] text-text-muted font-normal shrink-0">(وقت الاستلام)</span>
                </label>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Clock size={14} className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                    <input
                      type="text"
                      value={rentalData.checkoutTime}
                      onChange={(e) => setRentalData(prev => applyTimeChange(prev, { checkoutTime: e.target.value }))}
                      placeholder="e.g. 10:00 AM"
                      className="w-full p-2.5 pl-8 sm:pl-9 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium text-text-primary"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setRentalData(prev => applyTimeChange(prev, { checkoutTime: getCurrentFormattedTime() }))}
                    className="px-2.5 sm:px-3.5 py-2.5 bg-brand/10 hover:bg-brand/20 text-brand text-xs font-bold rounded-xl transition-all cursor-pointer shrink-0 border border-brand/20 flex items-center gap-1 shadow-2xs"
                    title="Set current time"
                  >
                    <Clock size={12} className="hidden sm:inline" />
                    <span>Now</span>
                  </button>
                </div>
              </div>

              {/* Expected End Date */}
              <div>
                <label className="text-xs font-semibold text-text-secondary flex items-center justify-between gap-1 mb-1 whitespace-nowrap">
                  <span className="truncate">Expected End Date</span>
                  <span className="text-[11px] text-text-muted font-normal shrink-0">(إلى تاريخ)</span>
                </label>
                <input
                  type="date"
                  min={rentalData.startDate}
                  value={rentalData.endDate}
                  onChange={(e) => {
                    const newEnd = e.target.value;
                    if (!newEnd) return;
                    hasManuallyEditedDatesRef.current = true;
                    const validEnd = newEnd < rentalData.startDate ? rentalData.startDate : newEnd;
                    setRentalData(prev => ({ ...prev, endDate: validEnd }));
                  }}
                  className="w-full p-2.5 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium"
                />
              </div>

              {/* Expected Return Time (وقت الإرجاع المتوقع) */}
              <div>
                <label className="text-xs font-semibold text-text-secondary flex items-center justify-between gap-1 mb-1 whitespace-nowrap">
                  <span className="flex items-center gap-1 min-w-0">
                    <Clock size={13} className="text-brand shrink-0" />
                    <span className="truncate">Return Time</span>
                  </span>
                  <span className="text-[11px] text-text-muted font-normal shrink-0">(وقت الإرجاع المتوقع)</span>
                </label>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Clock size={14} className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                    <input
                      type="text"
                      value={rentalData.checkinTime}
                      onChange={(e) => setRentalData(prev => applyTimeChange(prev, { checkinTime: e.target.value }))}
                      placeholder={rentalData.checkoutTime || "e.g. 10:00 AM"}
                      className="w-full p-2.5 pl-8 sm:pl-9 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium text-text-primary"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setRentalData(prev => applyTimeChange(prev, { checkinTime: prev.checkoutTime || getCurrentFormattedTime() }))}
                    className="px-2.5 sm:px-3.5 py-2.5 bg-gray-100 hover:bg-gray-200 text-text-primary text-xs font-bold rounded-xl transition-all cursor-pointer shrink-0 border border-border flex items-center gap-1 shadow-2xs"
                    title="Same as checkout time"
                  >
                    <span>Same</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Rental Duration & Editable Days indicator for Personalized */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
              <span className="text-text-muted">
                Rental Duration (مدة الإيجار):{" "}
                <strong className="text-brand font-bold">
                  {formatRentalDuration(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime)}
                </strong>
              </span>
              <RentalDaysControl
                days={calculateRentalDays(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime)}
                onChange={(nextDays) => {
                  hasManuallyEditedDatesRef.current = true;
                  const nextEnd = computeEndDateForRentalDays(rentalData.startDate, nextDays, rentalData.checkoutTime, rentalData.checkinTime);
                  setRentalData(prev => ({
                    ...prev,
                    rentalType: nextDays >= 30 ? "Monthly" : "Daily",
                    endDate: nextEnd,
                  }));
                }}
              />
              {rentalData.startDate > rentalData.endDate && (
                <span className="text-red-600 font-bold flex items-center gap-1 animate-pulse">
                  <AlertCircle size={13} />
                  <span>Expected End Date cannot be before Start Date</span>
                </span>
              )}
            </div>

            {/* Date Conflict Alert */}
            {(() => {
              const conflict = selectedUnit ? getUnitConflict(selectedUnit, rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime) : null;
              if (!conflict || conflict.reason !== "Booked") return null;
              const conflictStart = formatDateWords(conflict.startDate);
              const conflictEnd = formatDateWords(conflict.endDate);
              const returnHour = conflict.returnTime || "10:00 AM";

              const isTurnoverConflict = formatDateToInput(rentalData.startDate) === formatDateToInput(conflict.endDate);

              return (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 sm:p-3.5 flex items-start gap-2.5 text-xs text-red-700 animate-fade-in shadow-2xs">
                  <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-600" />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-red-800 text-xs">
                      <span>Date &amp; Time Conflict Detected</span>
                      <span className="text-[11px] font-normal text-red-600 bg-red-100 px-1.5 py-0.5 rounded">
                        تعارض في المواعيد
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-red-700 leading-relaxed">
                      This car is already booked from <span className="font-semibold underline">{conflictStart}</span> until <span className="font-semibold underline">{conflictEnd}</span> at <span className="font-semibold underline">{returnHour}</span>.
                      {isTurnoverConflict ? (
                        <> Please choose a <strong>Checkout Time (وقت الاستلام)</strong> after <strong>{returnHour}</strong>.</>
                      ) : (
                        <> Please choose different dates.</>
                      )}
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Card 2: Location, Mileage & Notes */}
          <div className="space-y-4 bg-gray-50/60 p-5 rounded-2xl border border-gray-100">
            <div>
              <label className="text-xs font-semibold text-text-secondary block mb-1 flex items-center gap-1">
                <MapPin size={13} className="text-emerald-600" />
                <span>Pickup Location (مكان الاستلام)</span>
              </label>
              <input
                type="text"
                value={rentalData.pickupLocation}
                onChange={e => setRentalData({ ...rentalData, pickupLocation: e.target.value })}
                placeholder="Main Office"
                className="w-full p-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none"
              />
            </div>

            {/* Vehicle Current Mileage (Editable Input) */}
            <div>
              <label className="text-xs font-semibold text-text-secondary block mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <Gauge size={13} className="text-brand" />
                  <span>Vehicle Current Mileage (العداد الحالي)</span>
                </span>
                <span className="text-[11px] text-text-muted font-normal">(km)</span>
              </label>
              <div className="relative">
                <Gauge size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                <input
                  type="number"
                  value={rentalData.checkoutMileage !== undefined && rentalData.checkoutMileage !== 0 ? rentalData.checkoutMileage : (selectedUnit?.mileage || "")}
                  onChange={(e) => {
                    const val = e.target.value === "" ? 0 : Number(e.target.value);
                    setRentalData(prev => ({ ...prev, checkoutMileage: val }));
                  }}
                  placeholder={String(selectedUnit?.mileage || 0)}
                  className="w-full p-2.5 pl-9 pr-12 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-bold text-text-primary"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-text-muted pointer-events-none">
                  km
                </span>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="text-xs font-semibold text-text-secondary block mb-1">
                Booking Purpose / Notes (ملاحظات أو سبب الاستلام)
              </label>
              <textarea
                rows={3}
                value={rentalData.notes}
                onChange={e => setRentalData({ ...rentalData, notes: e.target.value })}
                placeholder="Reason for personal booking, borrower notes, or custom remarks..."
                className="w-full p-2.5 rounded-xl border border-border bg-white text-xs outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand resize-none"
              />
            </div>
          </div>
        </div>

        {/* Card 3: Receiver Signature (توقيع المستلم / العميل) */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <PenTool size={16} className="text-brand" />
                <span>Receiver / Hirer Sign (توقيع المستلم / العميل)</span>
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                توقيع مستلم السيارة باليد أو القلم لإرفاقه بعقد الاستخدام الشخصي (Digital Signature for Receiver)
              </p>
            </div>
            {(signatureData || (isEditMode && editingContract?.customerSignature)) && (
              <button
                type="button"
                onClick={clearSignature}
                className="text-xs text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1 rounded-lg flex items-center gap-1.5 font-semibold cursor-pointer transition-colors self-start sm:self-auto"
              >
                <RotateCcw size={12} />
                <span>Clear Signature (مسح التوقيع)</span>
              </button>
            )}
          </div>

          <div id="personalized-customer-signature-box" className="space-y-3 bg-gray-50/60 p-4 sm:p-5 rounded-xl border border-gray-200">
            <div className="relative border-2 border-dashed border-gray-300 rounded-xl bg-white overflow-hidden shadow-inner touch-none">
              <canvas
                ref={canvasRef}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
                className="w-full h-44 sm:h-52 cursor-crosshair bg-white block select-none"
              />
              {!signatureData && !isDrawing && (!isEditMode || !editingContract?.customerSignature) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-gray-400 space-y-1.5 select-none">
                  <PenTool size={26} className="opacity-40 text-brand" />
                  <span className="text-xs sm:text-sm font-semibold text-gray-500">Draw receiver signature here (finger, mouse, stylus)</span>
                  <span className="text-xs text-gray-400 font-medium" dir="rtl">يرجى توقيع المستلم هنا باليد أو القلم</span>
                </div>
              )}
              <div className="absolute bottom-2 left-4 right-4 pointer-events-none flex items-center justify-between border-t border-dashed border-gray-200 pt-1 text-[10px] text-gray-400 uppercase tracking-widest font-semibold select-none">
                <span>Hirer Signature</span>
                <span>توقيع المستلم</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-text-muted">Touch screen or mouse/stylus to sign.</span>
              {(signatureData || (isEditMode && editingContract?.customerSignature)) ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                  <CheckCircle2 size={13} className="text-emerald-600" /> Signature Captured (تم التوقيع بنجاح)
                </span>
              ) : (
                <span className="text-text-muted text-xs">Optional / اختياري</span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ===================== DETERMINE WHAT TO RENDER =====================

  const renderDriverContractPreview = () => {
    const clientObj = clients.find((c) => String(c._id) === String(selectedClient));
    const vehicleObj = units.find((u) => String(u._id) === String(selectedVehicle));
    const totalDays = calculateRentalDays(
      rentalData.startDate,
      rentalData.endDate,
      rentalData.checkoutTime,
      rentalData.checkinTime
    );
    const collectionPrice = Number(rentalData.collectionAmount || 0);
    const calculatedDailyRate =
      totalDays > 0 ? Math.round((collectionPrice / totalDays) * 100) / 100 : collectionPrice;
    const extraFees = Number(rentalData.babySeatFee || 0) + Number(rentalData.deliveryFee || 0);
    const totalAmount = collectionPrice + extraFees;

    const previewContract = buildPreviewContractData({
      baseContract: editingContract || { contractType },
      vehicleObj,
      clientObj,
      rentalData,
      additionalDriver,
      inspectionPhotos,
      customerSignature: signatureData || editingContract?.customerSignature || null,
      adminSignature: adminSignatureData || DEFAULT_ADMIN_SIGNATURE,
      driverId: resolvedDriverId || currentUserId,
      redactContactForDriver: true,
      dailyRateOverride: calculatedDailyRate,
      totalAmountOverride: totalAmount,
    });

    return (
      <ContractPdfPreview
        contract={previewContract}
        isConfirmed={isContractPreviewConfirmed}
        onConfirmedChange={setIsContractPreviewConfirmed}
        hideClientContact={true}
      />
    );
  };

  const renderStepContent = () => {
    if (contractType === "Personalized") {
      // 3 Steps for Personalized: Car (1) → Client (2) → Dates (3)
      if (currentStep === 1) return renderVehicleSelector();
      if (currentStep === 2) return renderClientSelector();
      if (currentStep === 3) return renderPersonalizedData();
      return null;
    }

    if (contractType === "Delivery") {
      // Driver Delivery: Car (1) → Client (Optional) (2) → Rental Data & Driver (3) → [Inspection Photos (4) if Edit & Handed Over] → Review & Dispatch
      if (currentStep === 1) return renderVehicleSelector();
      if (currentStep === 2) return renderClientSelector();
      if (currentStep === 3) return renderRentalData();
      if (isEditHandedOver) {
        if (currentStep === 4) return renderInspectionPhotos();
        if (currentStep === 5) return renderReview();
      } else {
        if (currentStep === 4) return renderReview();
      }
      return null;
    }

    // Driver: Car (1) → Inspection Photos (2) → Client (3) → Rental Data (4) → Review & Sign (5) → PDF Contract (6)
    if (isDriver) {
      if (currentStep === 1) return renderVehicleSelector();
      if (currentStep === 2) return renderInspectionPhotos();
      if (currentStep === 3) return renderClientSelector();
      if (currentStep === 4) return renderRentalData();
      if (currentStep === 5) return renderReview();
      if (currentStep === 6) return renderDriverContractPreview();
      return null;
    }

    // Shop: Car (1) → Client (2) → Rental Data (3) → [Inspection Photos (4) if Edit & Handed Over] → Review & Create
    if (currentStep === 1) return renderVehicleSelector();
    if (currentStep === 2) return renderClientSelector();
    if (currentStep === 3) return renderRentalData();
    if (isEditHandedOver) {
      if (currentStep === 4) return renderInspectionPhotos();
      if (currentStep === 5) return renderReview();
    } else {
      if (currentStep === 4) return renderReview();
    }
    return null;
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-4 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 animate-fade-in-up">
        <div>
          <button
            onClick={() => router.push(isDriver ? "/driver" : "/bookings")}
            className="text-[11px] text-text-muted hover:text-text-primary flex items-center gap-1 mb-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={13} /> Back to {isDriver ? "Driver Operations" : "Bookings"}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-text-primary">
              {isEditMode 
                ? `Edit Rental Contract ${editingContract?.contractNumber ? `#${editingContract.contractNumber}` : ""}`
                : "Create New Booking"}
            </h1>
            {isEditMode && editingContract?.status && (
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                editingContract.status === "Active" ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                editingContract.status === "Completed" ? "bg-blue-50 text-blue-700 border-blue-200" :
                editingContract.status === "Delivered" ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                "bg-blue-50 text-blue-700 border-blue-200"
              }`}>
                {editingContract.status}
              </span>
            )}
          </div>
          <p className="text-xs text-text-secondary mt-0.5">
            {isEditMode 
              ? "Update vehicle, customer, rental schedule, extra fees, inspection photos, and terms."
              : isDriver
                ? "Driver Contract — select car and customer to create and activate the contract immediately without handover."
                : contractType === "Personalized"
                  ? "Personalized booking (مخصص) — select vehicle, choose client, set dates, and capture signatures. Direct booking without rental charges."
                  : contractType === "Delivery" 
                    ? "Delivery contract — driver will take the car to the client and register them on-site."
                    : "Shop contract — counter booking order. Vehicle handover, inspection, and customer signature are completed at handover."}
          </p>
        </div>

        {/* Contract Type Pill Switcher (Admins Only) */}
        {!isDriver && (
          <div className="bg-gray-100 p-1 rounded-xl grid grid-cols-1 sm:flex sm:flex-wrap items-center border border-gray-200/80 shadow-2xs w-full md:w-auto shrink-0 gap-1">
            <button
              type="button"
              onClick={() => {
                setContractType("Shop");
                if (currentStep > 4) setCurrentStep(4);
              }}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer text-center justify-center ${
                contractType === "Shop"
                  ? "bg-white text-brand shadow-2xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              <span>In-Store / Shop Contract (بالمحل)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setContractType("Delivery");
                if (currentStep > 4) setCurrentStep(4);
              }}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer text-center justify-center ${
                contractType === "Delivery"
                  ? "bg-white text-brand shadow-2xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              <span>Driver Delivery (توصيل للسائق)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setContractType("Personalized");
                if (currentStep > 2) setCurrentStep(2);
              }}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer text-center justify-center ${
                contractType === "Personalized"
                  ? "bg-white text-brand shadow-2xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              <span>Personalized (مخصص)</span>
            </button>
          </div>
        )}
      </div>

      {/* Stepper Header */}
      <div className="bg-card rounded-xl border border-border shadow-2xs p-2.5 sm:p-4 animate-fade-in-up stagger-1">
        <div className="relative w-full max-w-3xl mx-auto px-1 sm:px-3">
          {/* Background Track Line (connected precisely through centers of first and last circles) */}
          <div 
            className="absolute top-[14px] -translate-y-1/2 h-[2px] bg-gray-200 z-0 hidden sm:block pointer-events-none" 
            style={{
              left: `${100 / (2 * totalSteps)}%`,
              right: `${100 / (2 * totalSteps)}%`,
            }}
          />
          {/* Active Progress Line */}
          <div 
            className="absolute top-[14px] -translate-y-1/2 h-[2px] bg-brand z-0 transition-all duration-300 hidden sm:block pointer-events-none" 
            style={{
              left: `${100 / (2 * totalSteps)}%`,
              width: totalSteps > 1 
                ? `${((currentStep - 1) / (totalSteps - 1)) * (100 - (100 / totalSteps))}%` 
                : "0%",
            }}
          />
          
          <div className="flex items-start w-full relative z-10">
            {STEPS.map((step) => (
              <div 
                key={step.id} 
                className={`flex-1 min-w-0 flex flex-col items-center ${isEditMode ? "cursor-pointer" : ""}`}
                onClick={() => {
                  if (isEditMode) setCurrentStep(step.id);
                }}
              >
                <button 
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isEditMode) setCurrentStep(step.id);
                    else if (step.id < currentStep) setCurrentStep(step.id);
                    else if (step.id === currentStep + 1) handleNext();
                  }}
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[11px] transition-all duration-300 border-2 cursor-pointer ${
                    currentStep === step.id 
                      ? "border-brand bg-brand text-white shadow-sm shadow-brand/20 scale-105 ring-2 sm:ring-3 ring-white" 
                      : currentStep > step.id 
                      ? "border-brand bg-white text-brand ring-2 sm:ring-3 ring-white" 
                      : "border-gray-200 bg-white text-gray-400 ring-2 sm:ring-3 ring-white"
                  }`}
                >
                  {currentStep > step.id ? (
                    <CheckCircle size={13} className="text-brand shrink-0" />
                  ) : (
                    <span className="leading-none">{step.id}</span>
                  )}
                </button>
                <span 
                  className={`text-[11px] font-semibold hidden sm:block text-center w-full px-1 mt-1.5 leading-snug transition-colors ${
                    currentStep === step.id 
                      ? "text-brand font-bold" 
                      : currentStep > step.id 
                      ? "text-text-primary font-medium" 
                      : "text-text-muted"
                  }`}
                  title={step.title}
                >
                  {step.title}
                </span>
              </div>
            ))}
          </div>

          {/* Mobile Current Step Indicator */}
          <div className="sm:hidden text-center mt-2 pt-1.5 border-t border-border/50">
            <span className="text-[10px] font-bold text-brand uppercase tracking-wider">Step {currentStep} of {totalSteps}:</span>{" "}
            <span className="text-[11px] font-semibold text-text-primary">{STEPS.find(s => s.id === currentStep)?.title}</span>
          </div>
        </div>
      </div>

      {/* Wizard Step Content */}
      <div className="bg-card rounded-xl border border-border shadow-2xs p-3.5 sm:p-5 animate-fade-in-up stagger-2">
        {renderStepContent()}

        {/* Step Navigation Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-2.5 border-t border-border pt-3.5 sm:pt-4 mt-5 sm:mt-6">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              disabled={isLoading}
              className="px-4 py-2 rounded-lg border border-border text-text-secondary hover:bg-gray-50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer w-full sm:w-auto"
            >
              <ArrowLeft size={14} />
              <span>Previous Step</span>
            </button>
          ) : (
            <div className="hidden sm:block" />
          )}

          {currentStep < totalSteps ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              {isEditMode && (
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isLoading}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-2xs disabled:opacity-50 cursor-pointer w-full sm:w-auto"
                  title="Save all changes immediately"
                >
                  {isLoading ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                  <span>Save Changes (حفظ)</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer w-full sm:w-auto"
              >
                <span>{isDriver && currentStep === 5 ? "Preview PDF Contract" : "Next Step"}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isLoading}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-sm disabled:opacity-50 cursor-pointer w-full sm:w-auto"
            >
              {isLoading ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>{isEditMode ? "Saving Changes..." : "Creating Booking..."}</span>
                </>
              ) : (
                <>
                  <CheckCircle size={15} />
                  <span>
                    {isEditMode 
                      ? (isDriver ? "Confirm & Save Changes (تأكيد وحفظ)" : "Save Changes (حفظ التعديلات)")
                      : isDriver
                        ? "Confirm & Finish Contract"
                        : (contractType === "Delivery" 
                            ? "Create & Dispatch to Driver" 
                            : contractType === "Personalized"
                              ? "Create Booking (حجز السيارة)"
                              : "Create Shop Contract")}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Modal for creating or editing a client on the fly (with OCR scanner) */}
      <CreateClientModal
        isOpen={isClientModalOpen}
        clientToEdit={clientToEdit}
        allowDriverContactEdit={
          Boolean(
            isDriver &&
              clientToEdit?._id &&
              canEditClientRecord(clientToEdit) &&
              (driverAddedClientIds[String(clientToEdit._id)] ||
                Boolean(driverDraftContactMap[String(clientToEdit._id)]))
          )
        }
        onClose={() => {
          setIsClientModalOpen(false);
          setIsAddingForSecondDriver(false);
          setClientToEdit(null);
        }}
        onSuccess={handleClientModalSuccess}
      />

      {/* Modal for creating or editing a B2B Company (Only Company Name required, no ID/License scan) */}
      <CreateCompanyModal
        isOpen={isCompanyModalOpen}
        companyToEdit={companyToEdit}
        allowDriverContactEdit={
          Boolean(
            isDriver &&
              companyToEdit?._id &&
              canEditClientRecord(companyToEdit) &&
              (driverAddedClientIds[String(companyToEdit._id)] ||
                Boolean(driverDraftContactMap[String(companyToEdit._id)]))
          )
        }
        onClose={() => {
          setIsCompanyModalOpen(false);
          setCompanyToEdit(null);
        }}
        onSuccess={handleCompanyModalSuccess}
      />

      {/* Modal for creating a new vehicle on the fly (no card scan required) */}
      <CreateUnitModal
        isOpen={isCreateUnitModalOpen}
        isDriver={true}
        hideCardScan={true}
        onClose={() => setIsCreateUnitModalOpen(false)}
        onSuccess={(newUnit) => {
          setIsCreateUnitModalOpen(false);
          fetchUnits();
          if (newUnit && (newUnit._id || newUnit.id)) {
            const newId = newUnit._id || newUnit.id;
            setSelectedVehicle(newId);
            hasManuallyEditedKmRef.current = false;
            const days = calculateRentalDays(rentalData.startDate, rentalData.endDate, rentalData.checkoutTime, rentalData.checkinTime);
            const defaultRate = newUnit.dailyRate || 85;
            setRentalData((prev) => ({
              ...prev,
              dailyRate: defaultRate,
              collectionAmount: defaultRate * days,
              dailyKmLimit: Number(newUnit.dailyKmLimit) || 0,
              pricePerExtraKm: Number(newUnit.pricePerExtraKm) || 0,
              checkoutMileage: newUnit.mileage || 0,
            }));
            toast.success(`Vehicle "${newUnit.make} ${newUnit.model}" (${newUnit.plate}) registered and selected! ✓`);
          }
        }}
      />

      {/* Modal for selecting or creating second driver */}
      <SelectSecondDriverModal
        isOpen={isSelectSecondDriverModalOpen}
        onClose={() => setIsSelectSecondDriverModalOpen(false)}
        clients={clients}
        primaryClientId={selectedClient}
        selectedSecondDriverClientId={secondDriverClient?._id || null}
        hideClientPhone={isDriver}
        onSelectSecondDriver={handleSelectSecondDriver}
        onOpenCreateClientModal={() => {
          setIsAddingForSecondDriver(true);
          setIsClientModalOpen(true);
        }}
      />
    </div>
  );
}

export default function NewRentalAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto space-y-6 pb-20 animate-pulse p-4 sm:p-6">
          <div className="h-8 w-64 bg-gray-200 rounded-lg"></div>
          <div className="h-4 w-96 bg-gray-200 rounded-lg mt-2"></div>
          <div className="bg-white rounded-2xl border border-gray-100 p-8 h-28 mt-4"></div>
          <div className="bg-white rounded-2xl border border-gray-100 p-8 min-h-[400px]"></div>
        </div>
      }
    >
      <NewRentalAdminPageContent />
    </Suspense>
  );
}
