"use client";

import { useState, useEffect, useRef } from "react";
import { 
  X, 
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
  PenTool,
  Banknote,
  CreditCard,
  Coins,
  AlertCircle,
  UserPlus,
  Camera,
  Gauge,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Building2
} from "lucide-react";
import { ExecutiveCarIcon } from "@/components/icons/ExecutiveCarIcon";
import StatusBadge from "@/components/ui/StatusBadge";
import { useToast } from "@/components/providers/ToastProvider";
import { useSession } from "next-auth/react";
import CreateClientModal from "@/components/modals/CreateClientModal";
import CreateCompanyModal from "@/components/modals/CreateCompanyModal";
import SelectSecondDriverModal from "@/components/modals/SelectSecondDriverModal";
import FuelLevelSelector from "@/components/ui/FuelLevelSelector";
import PaymentMethodSelector from "@/components/ui/PaymentMethodSelector";
import RentalDaysControl from "@/components/ui/RentalDaysControl";
import VehicleInspectionPhotoCapture, { VEHICLE_ANGLES } from "@/components/ui/VehicleInspectionPhotoCapture";
import { areDatesOverlapping } from "@/lib/date-overlap";
import {
  calculateRentalDays,
  formatRentalDuration,
  getBusinessTodayISO,
  getBusinessTimeFormatted,
  addDaysToISODate,
  formatDateToInput,
  computeEndDateForRentalDays,
  formatDateWords,
  formatDateShort,
} from "@/lib/date-utils";
import { DEFAULT_ADMIN_SIGNATURE } from "@/lib/default-admin-signature";

const STEPS = [
  { id: 1, title: "Car", icon: ExecutiveCarIcon },
  { id: 2, title: "Client", icon: User },
  { id: 3, title: "Rental Data", icon: FileText },
  { id: 4, title: "Review & Create", icon: CheckCircle },
];

interface CreateContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  contractToEdit?: any;
}

export default function CreateContractModal({ 
  isOpen, 
  onClose, 
  onSuccess, 
  contractToEdit 
}: CreateContractModalProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [loadingData, setLoadingData] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const { data: session } = useSession();
  const isDriverRole = (session?.user as any)?.role === "driver";
  const currentUserId = (session?.user as any)?.id;

  // Search & Modals
  const [vehicleSearchQuery, setVehicleSearchQuery] = useState("");
  const [clientSearchQuery, setClientSearchQuery] = useState("");
  const [fleetFilter, setFleetFilter] = useState<"all" | "available">("all");
  const [showAllCars, setShowAllCars] = useState(false);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [isSelectSecondDriverModalOpen, setIsSelectSecondDriverModalOpen] = useState(false);
  const [secondDriverClient, setSecondDriverClient] = useState<any>(null);
  const [isAddingForSecondDriver, setIsAddingForSecondDriver] = useState(false);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const modalOverlayRef = useRef<HTMLDivElement>(null);

  // Automatically scroll modal body and overlay to top on step change
  useEffect(() => {
    if (modalBodyRef.current) {
      modalBodyRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (modalOverlayRef.current) {
      modalOverlayRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [currentStep]);

  // Signature canvas (Client)
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  // Signature canvas (Admin / Company) - Defaults to official stamp & signature
  const adminCanvasRef = useRef<HTMLCanvasElement>(null);
  const [adminSignatureData, setAdminSignatureData] = useState<string | null>(DEFAULT_ADMIN_SIGNATURE);
  const [isDrawingAdmin, setIsDrawingAdmin] = useState(false);

  // Data arrays
  const [units, setUnits] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);

  const currentDriver = drivers.find(d => 
    (d._id && String(d._id) === String(currentUserId)) || 
    (d.userId && String(d.userId) === String(currentUserId)) ||
    (d.email && session?.user?.email && d.email.toLowerCase() === session.user.email.toLowerCase())
  );
  const resolvedDriverId = currentDriver?._id || currentDriver?.userId || currentUserId || "";

  // Form State
  const getCurrentFormattedTime = () => getBusinessTimeFormatted();

  const initialModalStartDate = getBusinessTodayISO();
  const hasManuallyEditedKmRef = useRef(false);
  const [inspectionPhotos, setInspectionPhotos] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState({
    unitId: "",
    clientId: "",
    contractType: "Shop" as "Delivery" | "Shop",
    driverId: "",
    deliveryDriverId: "",
    returnDriverId: "",
    rentalType: "Daily" as "Daily" | "Monthly",
    customerType: "B2C" as "B2C" | "B2B",
    startDate: initialModalStartDate,
    endDate: addDaysToISODate(initialModalStartDate, 7),
    collectionAmount: 595, // Price driver or admin will collect for the rental
    advancePayment: 0, // Prepaid advance / عربون حجز السيارة
    dailyRate: 85,
    dailyKmLimit: 0,
    pricePerExtraKm: 0,
    depositAmount: 0,
    pickupLocation: "Main Office",
    dropoffLocation: "",
    checkoutTime: "10:00 AM",
    checkinTime: "",
    additionalDriverName: "",
    additionalDriverLicense: "",
    additionalDriverNationality: "",
    additionalDriverPhone: "",
    additionalDriverExpiry: "",
    additionalDriverIssuedAt: "",
    babySeatFees: 0,
    tintingFees: 0,
    deliveryCharges: 0,
    salikFees: 0,
    cleaningFees: 0,
    notes: "",
    checkoutFuelLevel: 100,
    checkoutMileage: 0,
    paymentMethod: "Cash",
    paymentStatus: "Pending" as "Pending" | "Partial" | "Paid",
  });

  const handleSelectSecondDriver = (client: any) => {
    if (!client) return;
    setSecondDriverClient(client);
    setFormData((prev) => ({
      ...prev,
      additionalDriverName: client.name || "",
      additionalDriverLicense: client.licenseNumber || "",
      additionalDriverNationality: client.nationality || "",
      additionalDriverPhone: isDriverRole ? "" : (client.phone || ""),
      additionalDriverExpiry: client.licenseExpiry
        ? formatDateToInput(client.licenseExpiry)
        : "",
      additionalDriverIssuedAt: client.address || "Dubai",
    }));
    toast.success(`Selected "${client.name}" as Second Driver.`);
  };

  const handleRemoveSecondDriver = () => {
    setSecondDriverClient(null);
    setFormData((prev) => ({
      ...prev,
      additionalDriverName: "",
      additionalDriverLicense: "",
      additionalDriverNationality: "",
      additionalDriverPhone: "",
      additionalDriverExpiry: "",
      additionalDriverIssuedAt: "",
    }));
    toast.info("Second driver removed.");
  };

  const handleClientModalSuccess = (newClient?: any) => {
    fetchData();
    if (newClient) {
      if (isAddingForSecondDriver) {
        handleSelectSecondDriver(newClient);
        setIsAddingForSecondDriver(false);
        toast.success(`Registered "${newClient.name}" and automatically selected as Second Driver!`);
      } else {
        setFormData((prev) => ({ ...prev, clientId: newClient._id || newClient.id }));
        toast.success(`Registered "${newClient.name}" and selected as Primary Customer!`);
      }
    }
    setIsClientModalOpen(false);
  };

  const handleCompanyModalSuccess = (newCompany?: any) => {
    fetchData();
    if (newCompany) {
      setFormData((prev) => ({
        ...prev,
        customerType: "B2B",
        clientId: newCompany._id || newCompany.id,
      }));
    }
    setIsCompanyModalOpen(false);
  };

  const fetchData = async () => {
    setLoadingData(true);
    try {
      const [unitsRes, clientsRes, driversRes] = await Promise.all([
        fetch("/api/units?slim=true", { cache: "no-store" }),
        fetch("/api/clients?slim=true&skipStats=true", { cache: "no-store" }),
        fetch("/api/drivers?slim=true", { cache: "no-store" })
      ]);
      
      const unitsData = await unitsRes.json();
      const clientsData = await clientsRes.json();
      const driversData = await driversRes.json();

      setUnits(unitsData.units || (Array.isArray(unitsData) ? unitsData : []));
      setClients(clientsData.clients || (Array.isArray(clientsData) ? clientsData : []));
      setDrivers(Array.isArray(driversData) ? driversData : (driversData.drivers || []));
    } catch (err: any) {
      setError("Failed to load vehicles, customers, or drivers.");
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setCurrentStep(1);
      setError(null);
      setVehicleSearchQuery("");
      setClientSearchQuery("");
      setFleetFilter("all");
      hasManuallyEditedKmRef.current = false;
      fetchData();

      if (contractToEdit) {
        const editUnitId = contractToEdit.unitId?._id || contractToEdit.unitId || "";
        const editClientId = contractToEdit.clientId?._id || contractToEdit.clientId || "";
        const editDeliveryDriverId = contractToEdit.deliveryDriverId?._id || contractToEdit.deliveryDriverId || contractToEdit.driverId?._id || contractToEdit.driverId || "";
        const editReturnDriverId = contractToEdit.returnDriverId?._id || contractToEdit.returnDriverId || "";

        const editDailyRate = contractToEdit.dailyRate || 85;
        const editDays = calculateRentalDays(contractToEdit.startDate, contractToEdit.endDate, contractToEdit.checkoutTime, contractToEdit.checkinTime);
        const editExtraFees =
          (Number(contractToEdit.babySeatFees) || 0) +
          (Number(contractToEdit.tintingFees) || 0) +
          (Number(contractToEdit.deliveryCharges) || 0) +
          (Number(contractToEdit.salikFees) || 0) +
          (Number(contractToEdit.cleaningFees) || 0);
        const rawEditCollection = contractToEdit.totalAmount !== undefined
          ? Math.max(0, Number(contractToEdit.totalAmount) - editExtraFees)
          : (editDailyRate * editDays);
        const wasRoundedUpFromExtraHours =
          contractToEdit.totalAmount !== undefined &&
          editDailyRate > 0 &&
          Number(contractToEdit.totalDays) > editDays &&
          Math.abs(rawEditCollection - (editDailyRate * Number(contractToEdit.totalDays))) <= 1;
        const editCollectionAmount = wasRoundedUpFromExtraHours
          ? Math.round(editDailyRate * editDays * 100) / 100
          : rawEditCollection;

        setSignatureData(contractToEdit.customerSignature || null);
        setAdminSignatureData(contractToEdit.adminSignature || DEFAULT_ADMIN_SIGNATURE);
        setFormData({
          unitId: editUnitId,
          clientId: editClientId,
          contractType: contractToEdit.contractType || (editDeliveryDriverId ? "Delivery" : "Shop"),
          driverId: isDriverRole ? currentUserId : editDeliveryDriverId,
          deliveryDriverId: editDeliveryDriverId,
          returnDriverId: editReturnDriverId,
          rentalType: contractToEdit.rentalType || (editDays >= 30 ? "Monthly" : "Daily"),
          customerType: contractToEdit.customerType || "B2C",
          startDate: formatDateToInput(contractToEdit.startDate),
          endDate: formatDateToInput(contractToEdit.endDate),
          collectionAmount: editCollectionAmount,
          advancePayment: contractToEdit.advancePayment || 0,
          dailyRate: editDailyRate,
          dailyKmLimit: contractToEdit.dailyKmLimit || 0,
          pricePerExtraKm: contractToEdit.pricePerExtraKm || 0,
          depositAmount: contractToEdit.depositAmount || 0,
          pickupLocation: contractToEdit.pickupLocation || "Main Office",
          dropoffLocation: contractToEdit.dropoffLocation || "",
          checkoutTime: contractToEdit.checkoutTime || "10:00 AM",
          checkinTime: contractToEdit.checkinTime || "",
          additionalDriverName: contractToEdit.additionalDriverName || "",
          additionalDriverLicense: contractToEdit.additionalDriverLicense || "",
          additionalDriverNationality: contractToEdit.additionalDriverNationality || "",
          additionalDriverPhone: contractToEdit.additionalDriverPhone || "",
          additionalDriverExpiry: contractToEdit.additionalDriverExpiry ? formatDateToInput(contractToEdit.additionalDriverExpiry) : "",
          additionalDriverIssuedAt: contractToEdit.additionalDriverIssuedAt || "",
          babySeatFees: contractToEdit.babySeatFees || 0,
          tintingFees: contractToEdit.tintingFees || 0,
          deliveryCharges: contractToEdit.deliveryCharges || 0,
          salikFees: contractToEdit.salikFees || 0,
          cleaningFees: contractToEdit.cleaningFees || 0,
          notes: contractToEdit.notes || "",
          checkoutFuelLevel: contractToEdit.checkoutFuelLevel || 100,
          checkoutMileage: contractToEdit.checkoutMileage || 0,
          paymentMethod: contractToEdit.paymentMethod || "Cash",
          paymentStatus: contractToEdit.paymentStatus || "Pending",
        });
        const initialPhotos: Record<string, string> = {};
        if (Array.isArray(contractToEdit.inspectionPhotos)) {
          contractToEdit.inspectionPhotos.forEach((url: string, idx: number) => {
            if (url && VEHICLE_ANGLES[idx]) {
              initialPhotos[VEHICLE_ANGLES[idx]] = url;
            }
          });
        }
        setInspectionPhotos(initialPhotos);
        if (contractToEdit.additionalDriverName) {
          setSecondDriverClient({
            name: contractToEdit.additionalDriverName,
            licenseNumber: contractToEdit.additionalDriverLicense,
            phone: contractToEdit.additionalDriverPhone,
            nationality: contractToEdit.additionalDriverNationality,
          });
        } else {
          setSecondDriverClient(null);
        }
      } else {
        setSecondDriverClient(null);
        setSignatureData(null);
        setAdminSignatureData(null);
        setInspectionPhotos({});
        setFormData({
          unitId: "",
          clientId: "",
          contractType: isDriverRole ? "Delivery" : ("Shop" as "Shop" | "Delivery"),
          driverId: isDriverRole ? (resolvedDriverId || currentUserId) : "",
          deliveryDriverId: isDriverRole ? (resolvedDriverId || currentUserId) : "",
          returnDriverId: "",
          rentalType: "Daily",
          customerType: "B2C",
          startDate: getBusinessTodayISO(),
          endDate: addDaysToISODate(getBusinessTodayISO(), 7),
          collectionAmount: 595,
          advancePayment: 0,
          dailyRate: 85,
          dailyKmLimit: 0,
          pricePerExtraKm: 0,
          depositAmount: 0,
          pickupLocation: "Main Office",
          dropoffLocation: "",
          checkoutTime: "10:00 AM",
          checkinTime: "",
          additionalDriverName: "",
          additionalDriverLicense: "",
          additionalDriverNationality: "",
          additionalDriverPhone: "",
          additionalDriverExpiry: "",
          additionalDriverIssuedAt: "",
          babySeatFees: 0,
          tintingFees: 0,
          deliveryCharges: 0,
          salikFees: 0,
          cleaningFees: 0,
          checkoutFuelLevel: 100,
          checkoutMileage: 0,
          notes: "",
          paymentMethod: "Cash",
          paymentStatus: "Pending",
        });
      }
    }
  }, [isOpen, contractToEdit]);

  // Synchronize driver assignment for driver role when drivers list loads
  useEffect(() => {
    if (isDriverRole && isOpen) {
      const match = drivers.find(d => 
        (d._id && String(d._id) === String(currentUserId)) || 
        (d.userId && String(d.userId) === String(currentUserId)) ||
        (d.email && session?.user?.email && d.email.toLowerCase() === session.user.email.toLowerCase())
      );
      const targetId = match?._id || match?.userId || currentUserId || "";
      if (targetId) {
        setFormData(prev => ({
          ...prev,
          contractType: "Delivery",
          deliveryDriverId: targetId,
          driverId: targetId,
        }));
      }
    }
  }, [isDriverRole, isOpen, drivers, currentUserId, session]);

  const isCurrentContractUnit = (unitId: string) => {
    if (!contractToEdit) return false;
    const currentId = contractToEdit.unitId?._id || contractToEdit.unitId;
    return currentId === unitId;
  };

  const getUnitConflict = (unit: any, startDateStr?: string, endDateStr?: string, reqCheckoutTime?: string, reqCheckinTime?: string) => {
    if (!unit) return null;
    if (unit.status === "Maintenance" || unit.status === "Out of Service") {
      return { reason: unit.status };
    }
    const currentContractId = contractToEdit?._id || contractToEdit?.id;
    const startStr = startDateStr || formData.startDate;
    const endStr = endDateStr || formData.endDate;
    if (!startStr || !endStr) return null;

    const checkoutT = reqCheckoutTime !== undefined ? reqCheckoutTime : formData.checkoutTime;
    const checkinT = reqCheckinTime !== undefined ? reqCheckinTime : formData.checkinTime;

    if (Array.isArray(unit.activeBookings) && unit.activeBookings.length > 0) {
      for (const booking of unit.activeBookings) {
        if (currentContractId && (booking.contractId === currentContractId || booking._id === currentContractId)) {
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
    if (isCurrentContractUnit(unit._id)) return true;
    return !getUnitConflict(unit, startDateStr, endDateStr, reqCheckoutTime, reqCheckinTime);
  };

  const handleNext = () => {
    if (currentStep === 1) {
      if (!formData.unitId) {
        toast.error("Please select a car first.");
        return;
      }
      const selectedUnit = units.find(u => u._id === formData.unitId);
      if (selectedUnit && (selectedUnit.status === "Maintenance" || selectedUnit.status === "Out of Service")) {
        toast.error(`The selected car is currently in ${selectedUnit.status} and cannot be booked.`);
        return;
      }
    }
    if (currentStep === 2 && !formData.clientId) {
      toast.error("Please select a client first.");
      return;
    }
    if (currentStep === 3) {
      const selectedUnit = units.find(u => u._id === formData.unitId);
      const conflict = selectedUnit ? getUnitConflict(selectedUnit, formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime) : null;
      if (conflict && !isCurrentContractUnit(formData.unitId)) {
        if (conflict.reason === "Booked") {
          const conflictEnd = formatDateShort(conflict.endDate);
          const returnHour = conflict.returnTime || "10:00 AM";
          toast.error(`Date Conflict: This car is booked until ${conflictEnd} at ${returnHour}. Please select a checkout time after ${returnHour} or choose another car.`);
        } else {
          toast.error(`The selected car is currently in ${conflict.reason} and cannot be booked.`);
        }
        return;
      }
    }
    if (currentStep < STEPS.length) {
      setCurrentStep((c) => c + 1);
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      modalOverlayRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleBack = () => {
    setError(null);
    setCurrentStep((prev) => Math.max(1, prev - 1));
    modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    modalOverlayRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Signature Handlers
  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDrawing(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== canvas.offsetWidth) {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }
    const rect = canvas.getBoundingClientRect();
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#000000";
    ctx.lineTo(clientX - rect.left, clientY - rect.top);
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
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  // Admin Signature Handlers
  const startDrawingAdmin = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDrawingAdmin(true);
    const canvas = adminCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== canvas.offsetWidth) {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
  };

  const drawAdmin = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawingAdmin) return;
    const canvas = adminCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }
    const rect = canvas.getBoundingClientRect();
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#000000";
    ctx.lineTo(clientX - rect.left, clientY - rect.top);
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
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const autoSignAdmin = () => {
    const canvas = adminCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== canvas.offsetWidth) {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const adminName = session?.user?.name || "Leon Car Rental";
    ctx.font = "italic bold 22px cursive, sans-serif";
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(adminName, canvas.width / 2, canvas.height / 2);
    setAdminSignatureData(canvas.toDataURL("image/png"));
    toast.success(`Signed as ${adminName}`);
  };

  const handleSubmit = async () => {
    if (!formData.unitId || !formData.clientId) {
      toast.error("Please select both a car and a customer.");
      return;
    }

    if (formData.startDate && formData.endDate) {
      const s = formatDateToInput(formData.startDate);
      const e = formatDateToInput(formData.endDate);
      if (s && e && s > e) {
        toast.error("Start date cannot be after expected end date. Please adjust the return date. (تاريخ البداية لا يمكن أن يكون بعد تاريخ الإرجاع)");
        return;
      }
    }

    const selectedUnit = units.find(u => u._id === formData.unitId);
    const conflict = selectedUnit ? getUnitConflict(selectedUnit, formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime) : null;
    if (conflict && !isCurrentContractUnit(formData.unitId)) {
      if (conflict.reason === "Booked") {
        const conflictEnd = formatDateShort(conflict.endDate);
        const returnHour = conflict.returnTime || "10:00 AM";
        toast.error(`Date Conflict: This car is booked until ${conflictEnd} at ${returnHour}. Please select a checkout time after ${returnHour} or choose another car.`);
      } else {
        toast.error(`The selected car is in ${conflict.reason} and cannot be booked.`);
      }
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const days = calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime);
      const collectionPrice = Number(formData.collectionAmount || (days * Number(formData.dailyRate)));
      const calculatedDailyRate = days > 0 ? Math.round((collectionPrice / days) * 100) / 100 : collectionPrice;
      const calculatedTotal = collectionPrice + 
        (Number(formData.babySeatFees) || 0) + 
        (Number(formData.tintingFees) || 0) + 
        (Number(formData.deliveryCharges) || 0) + 
        (Number(formData.salikFees) || 0) + 
        (Number(formData.cleaningFees) || 0);
      
      const contractId = contractToEdit?._id || contractToEdit?.id;
      const url = contractToEdit ? `/api/contracts/${contractId}` : "/api/contracts";
      const method = contractToEdit ? "PUT" : "POST";

      const orderedInspectionPhotos = VEHICLE_ANGLES.map(angle => inspectionPhotos[angle] || "");

      const advancePaid = Number(formData.advancePayment || 0);
      const determinedPaymentStatus = formData.paymentStatus !== "Pending"
        ? formData.paymentStatus
        : (advancePaid >= calculatedTotal ? "Paid" : (advancePaid > 0 ? "Partial" : "Pending"));
      const determinedContractType = isDriverRole ? "Delivery" : (formData.deliveryDriverId ? "Delivery" : "Shop");
      const assignedDeliveryDriverId = isDriverRole 
        ? (resolvedDriverId || currentUserId || formData.deliveryDriverId)
        : formData.deliveryDriverId;

      const payload = {
        ...formData,
        advancePayment: advancePaid,
        paymentStatus: determinedPaymentStatus,
        checkoutMileage: Number(formData.checkoutMileage) >= 0 ? Number(formData.checkoutMileage) : 0,
        contractType: determinedContractType,
        deliveryDriverId: assignedDeliveryDriverId,
        driverId: assignedDeliveryDriverId,
        dailyRate: calculatedDailyRate,
        totalDays: days,
        totalAmount: calculatedTotal,
        inspectionPhotos: orderedInspectionPhotos,
        customerSignature: signatureData,
        adminSignature: adminSignatureData || DEFAULT_ADMIN_SIGNATURE,
        ...(!contractToEdit && { 
          status: "Draft",
          deliveryStatus: "Pending",
          isDispatched: isDriverRole ? true : false,
        })
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Failed to save contract.");
      }

      toast.success(contractToEdit ? "Contract updated successfully!" : "Booking created successfully!");
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to save contract");
      toast.error(err.message || "Failed to save contract");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  // Filter Units: By default show all fleet; allow filtering to only cars available for selected dates
  const availableUnits = units.filter(u => isUnitBookable(u, formData.startDate, formData.endDate));
  const baseUnits = fleetFilter === "available" ? availableUnits : units;
  const filteredUnits = baseUnits.filter(u => {
    if (!vehicleSearchQuery) return true;
    const q = vehicleSearchQuery.toLowerCase();
    return (
      u.make?.toLowerCase().includes(q) ||
      u.model?.toLowerCase().includes(q) ||
      u.plate?.toLowerCase().includes(q)
    );
  });

  // Filter Clients by B2C vs B2B (show latest 6 by default, or all matching search, and always include selected)
  const isB2BMode = formData.customerType === "B2B";
  const typeFilteredClients = clients.filter(c => {
    const isCorp = c.customerType === "B2B" || c.clientType === "Corporate" || Boolean(c.companyName);
    return isB2BMode ? isCorp : !isCorp;
  });

  const filteredClients = clientSearchQuery
    ? typeFilteredClients.filter(c =>
        c.name?.toLowerCase().includes(clientSearchQuery.toLowerCase()) ||
        c.companyName?.toLowerCase().includes(clientSearchQuery.toLowerCase()) ||
        (!isDriverRole && c.phone?.toLowerCase().includes(clientSearchQuery.toLowerCase())) ||
        c.idNumber?.toLowerCase().includes(clientSearchQuery.toLowerCase())
      )
    : (() => {
        const top6 = typeFilteredClients.slice(0, 6);
        if (formData.clientId && !top6.some(c => c._id === formData.clientId)) {
          const selected = clients.find(c => c._id === formData.clientId);
          if (selected) return [selected, ...top6];
        }
        return top6;
      })();

  const selectedVehicleObj = units.find((u) => u._id === formData.unitId);
  const selectedClientObj = clients.find((c) => c._id === formData.clientId);
  const selectedDeliveryDriverObj = drivers.find((d) => (d._id || d.userId) === formData.deliveryDriverId) || (isDriverRole ? currentDriver : undefined);

  const durationDays = calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime);
  const calculatedTotalRent = (durationDays * Number(formData.dailyRate)) + 
    (Number(formData.babySeatFees) || 0) + 
    (Number(formData.tintingFees) || 0) + 
    (Number(formData.deliveryCharges) || 0) + 
    (Number(formData.salikFees) || 0) + 
    (Number(formData.cleaningFees) || 0);

  return (
    <div ref={modalOverlayRef} className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className="bg-white w-full max-w-6xl rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden border border-border flex flex-col max-h-[94dvh] sm:max-h-[90vh]">
        
        {/* ================= MODAL HEADER ================= */}
        <div className="px-3.5 py-2.5 sm:px-6 sm:py-4 border-b border-border flex justify-between items-center bg-white shrink-0">
          <div>
            <h1 className="text-xl font-bold text-text-primary">
              {contractToEdit ? "Edit Rental Contract" : "Create New Booking"}
            </h1>
            <p className="text-xs text-text-secondary mt-0.5">
              {contractToEdit 
                ? "Update vehicle, customer, rental schedule, and financial terms." 
                : "Configure vehicle, customer, and rental schedule. The official contract is signed and activated by the driver upon vehicle delivery."}
            </p>
          </div>

          <button 
            type="button"
            onClick={onClose}
            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-gray-100 active:scale-95 rounded-xl transition-all cursor-pointer shrink-0 ml-2"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        {/* ================= STEPPER HEADER (MATCHES BOOKINGS/NEW) ================= */}
        <div className="bg-card border-b border-border p-3 sm:p-6 shrink-0">
          <div className="relative w-full max-w-3xl mx-auto px-2 sm:px-4">
            {/* Background Track Line (connected precisely through centers of first and last circles) */}
            <div 
              className="absolute top-[18px] -translate-y-1/2 h-[2px] bg-gray-200 z-0 hidden sm:block pointer-events-none" 
              style={{
                left: `${100 / (2 * STEPS.length)}%`,
                right: `${100 / (2 * STEPS.length)}%`,
              }}
            />
            {/* Active Progress Line */}
            <div 
              className="absolute top-[18px] -translate-y-1/2 h-[2px] bg-brand z-0 transition-all duration-300 hidden sm:block pointer-events-none" 
              style={{
                left: `${100 / (2 * STEPS.length)}%`,
                width: STEPS.length > 1 
                  ? `${((currentStep - 1) / (STEPS.length - 1)) * (100 - (100 / STEPS.length))}%` 
                  : "0%",
              }}
            />
            
            <div className="flex items-start w-full relative z-10">
              {STEPS.map((step) => (
                <div key={step.id} className="flex-1 min-w-0 flex flex-col items-center">
                  <button 
                    type="button"
                    onClick={() => {
                      if (contractToEdit || step.id <= currentStep) {
                        if (step.id > 1 && !formData.unitId) {
                          toast.error("Please select a car first.");
                          return;
                        }
                        const selectedUnit = units.find(u => u._id === formData.unitId);
                        if (step.id > 1 && selectedUnit && !isUnitBookable(selectedUnit)) {
                          toast.error(`The selected car is currently ${selectedUnit.status || "Delivered/Rented"} and cannot be booked.`);
                          return;
                        }
                        if (step.id > 2 && !formData.clientId) {
                          toast.error("Please select a client first.");
                          return;
                        }
                        setCurrentStep(step.id);
                      } else if (step.id === currentStep + 1) {
                        handleNext();
                      }
                    }}
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-300 border-2 cursor-pointer ${
                      currentStep === step.id 
                        ? "border-brand bg-brand text-white shadow-md shadow-brand/20 scale-105 ring-4 ring-white" 
                        : currentStep > step.id 
                        ? "border-brand bg-white text-brand ring-4 ring-white" 
                        : "border-gray-200 bg-white text-gray-400 ring-4 ring-white"
                    }`}
                  >
                    {currentStep > step.id ? (
                      <CheckCircle size={15} className="text-brand shrink-0" />
                    ) : (
                      <span className="leading-none">{step.id}</span>
                    )}
                  </button>
                  <span 
                    className={`text-xs font-semibold hidden sm:block text-center w-full px-1 mt-2.5 leading-snug transition-colors ${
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
          </div>
        </div>

        {/* ================= MODAL BODY / WIZARD CONTENT ================= */}
        <div ref={modalBodyRef} className="p-3.5 sm:p-8 overflow-y-auto flex-1 custom-scrollbar overscroll-contain space-y-4 sm:space-y-6">
          
          {error && (
            <div className="bg-red-50 text-red-700 p-3.5 sm:p-4 rounded-xl text-xs sm:text-sm font-medium border border-red-200 shadow-2xs animate-fade-in">
              <span>{error}</span>
            </div>
          )}

          {loadingData ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <Loader2 size={36} className="text-brand animate-spin" />
              <p className="text-sm text-text-secondary font-medium">Loading cars &amp; client records...</p>
            </div>
          ) : (
            <>
              {/* ==================== STEP 1: CAR ==================== */}
              {currentStep === 1 && (
                <div className="space-y-6 animate-fade-in-up">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-text-primary">Step 1: Select Car</h2>
                      <p className="text-xs text-text-muted mt-0.5">Select an available car to assign to this contract</p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                      {/* Car Availability Filter */}
                      <div className="flex bg-gray-100 p-0.5 rounded-xl border border-gray-200 shrink-0">
                        <button
                          type="button"
                          onClick={() => setFleetFilter("all")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            fleetFilter === "all"
                              ? "bg-white text-brand shadow-xs"
                              : "text-text-muted hover:text-text-primary"
                          }`}
                        >
                          All Cars ({units.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFleetFilter("available")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            fleetFilter === "available"
                              ? "bg-white text-brand shadow-xs"
                              : "text-text-muted hover:text-text-primary"
                          }`}
                        >
                          Available ({availableUnits.length})
                        </button>
                      </div>

                      <div className="relative w-full sm:w-64">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
                        <input
                          type="text"
                          placeholder="Search by make, model, plate..."
                          value={vehicleSearchQuery}
                          onChange={(e) => setVehicleSearchQuery(e.target.value)}
                          className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  {filteredUnits.length === 0 ? (
                    <div className="text-center py-12 border-2 border-dashed border-border rounded-2xl bg-gray-50/50">
                      <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3 border border-red-100">
                        <AlertCircle size={28} />
                      </div>
                      <p className="text-sm font-bold text-text-primary">
                        {fleetFilter === "available" ? "No Available Cars" : "No matching cars found"}
                      </p>
                      <p className="text-xs text-text-muted mt-1 max-w-sm mx-auto">
                        {fleetFilter === "available" 
                          ? "All cars are currently booked or under maintenance. Switch to All Cars to view fleet."
                          : "No cars match your search keywords. Try searching by make, model, or license plate."}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {(showAllCars || filteredUnits.length <= 3 
                          ? filteredUnits 
                          : (() => {
                              const top3 = filteredUnits.slice(0, 3);
                              if (formData.unitId && !top3.some(u => u._id === formData.unitId)) {
                                const sel = filteredUnits.find(u => u._id === formData.unitId);
                                if (sel) return [...top3, sel];
                              }
                              return top3;
                            })()
                        ).map((unit) => {
                          const isSelected = formData.unitId === unit._id;
                          const conflict = getUnitConflict(unit, formData.startDate, formData.endDate);
                          const isAvailable = !conflict || isCurrentContractUnit(unit._id);

                          return (
                            <div
                              key={unit._id}
                              onClick={() => {
                                if (unit.status === "Maintenance" || unit.status === "Out of Service") {
                                  toast.error(`This car is currently in ${unit.status} and cannot be booked.`);
                                  return;
                                }
                                const days = calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime);
                                const rate = unit.dailyRate || 85;
                                hasManuallyEditedKmRef.current = false;
                                setFormData(prev => ({
                                  ...prev,
                                  unitId: unit._id,
                                  dailyRate: rate,
                                  collectionAmount: rate * days,
                                  dailyKmLimit: Number(unit.dailyKmLimit) || 0,
                                  pricePerExtraKm: Number(unit.pricePerExtraKm) || 0,
                                  checkoutMileage: unit.mileage ?? prev.checkoutMileage ?? 0,
                                }));

                                if (conflict && conflict.reason === "Booked") {
                                  const conflictStart = formatDateShort(conflict.startDate);
                                  const conflictEnd = formatDateShort(conflict.endDate);
                                  toast.info(`Selected ${unit.make} ${unit.model}. Note: It is booked from ${conflictStart} to ${conflictEnd}. Please choose non-overlapping dates.`);
                                } else {
                                  toast.success(`Selected ${unit.make} ${unit.model} (${unit.plate})`);
                                }
                              }}
                              className={`bg-card rounded-2xl border p-5 flex flex-col transition-all group cursor-pointer card-hover ${
                                isSelected 
                                  ? "border-brand bg-brand-light/20 ring-2 ring-brand/30 shadow-md" 
                                  : "border-border shadow-sm hover:border-gray-300"
                              }`}
                            >
                              <div className="flex justify-between items-start mb-2">
                                <div>
                                  <p className="text-[11px] uppercase tracking-wider text-text-muted font-bold mb-0.5">
                                    {unit.make} • {unit.year || new Date().getFullYear()}
                                  </p>
                                  <h3 className="text-base font-bold text-text-primary leading-tight">{unit.model}</h3>
                                </div>
                                {isSelected ? (
                                  <span className="bg-brand text-white p-1 rounded-full"><CheckCircle2 size={16} /></span>
                                ) : conflict?.reason === "Booked" ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                    Booked ({formatDateShort(conflict.startDate)} - {formatDateShort(conflict.endDate)})
                                  </span>
                                ) : unit.status === "Maintenance" || unit.status === "Out of Service" ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                    {unit.status}
                                  </span>
                                ) : (
                                  <StatusBadge variant="available" text="Available" />
                                )}
                              </div>
                              
                              <div className="flex-1 flex items-center justify-center min-h-[130px] my-3 relative bg-gray-50/70 rounded-xl border border-gray-100 group-hover:bg-gray-100/60 transition-colors">
                                {unit.images && unit.images.length > 0 ? (
                                  <img src={unit.images[0]} alt={unit.model} className="max-w-full max-h-28 object-contain drop-shadow-sm group-hover:scale-105 transition-transform duration-300" />
                                ) : (
                                  <ExecutiveCarIcon size={44} className="text-gray-300" />
                                )}
                              </div>

                              <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                                <span className="font-mono text-text-muted bg-gray-100 px-2 py-0.5 rounded">{unit.plate}</span>
                                <div>
                                  <span className="text-base font-bold text-text-primary">AED {unit.dailyRate || 85}</span>
                                  <span className="text-text-muted text-[11px]">/day</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {filteredUnits.length > 3 && (
                        <div className="flex justify-center pt-2">
                          <button
                            type="button"
                            onClick={() => setShowAllCars(prev => !prev)}
                            className="px-6 py-2.5 bg-white hover:bg-gray-50 text-text-primary text-xs font-bold rounded-xl border border-border shadow-xs hover:shadow transition-all flex items-center gap-2 cursor-pointer group"
                          >
                            {showAllCars ? (
                              <>
                                <span>Show Less (عرض 3 فقط)</span>
                                <ChevronUp size={16} className="text-text-muted group-hover:text-text-primary transition-transform" />
                              </>
                            ) : (
                              <>
                                <span>Show More Cars (عرض المزيد من السيارات) — +{filteredUnits.length - 3}</span>
                                <ChevronDown size={16} className="text-text-muted group-hover:text-text-primary transition-transform" />
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ==================== STEP 2: CLIENT ==================== */}
              {currentStep === 2 && (
                <div className="space-y-5 animate-fade-in-up">
                  {/* Step 2.1: Select B2C vs B2B FIRST before choosing client/company */}
                  <div className="bg-gray-50/80 p-3 sm:p-3.5 rounded-2xl border border-gray-200/80">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                      <span className="text-xs font-bold text-text-primary flex items-center gap-1.5 whitespace-nowrap shrink-0">
                        {isB2BMode ? <Building2 size={15} className="text-brand shrink-0" /> : <User size={15} className="text-brand shrink-0" />}
                        <span>Customer Type (نوع العميل)</span>
                      </span>
                      <div className="grid grid-cols-2 gap-2 p-1 bg-white rounded-xl border border-gray-200 shadow-2xs w-full md:w-auto md:min-w-[420px]">
                        <button
                          type="button"
                          onClick={() => {
                            setFormData(prev => ({ ...prev, customerType: "B2C", clientId: "" }));
                            setClientSearchQuery("");
                          }}
                          className={`py-2 px-3 sm:px-4 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                            !isB2BMode
                              ? "bg-brand text-white shadow-xs"
                              : "text-text-secondary hover:text-text-primary hover:bg-gray-100"
                          }`}
                        >
                          <User size={14} className="shrink-0" />
                          <span className="whitespace-nowrap">B2C (Individual / فردي)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormData(prev => ({ ...prev, customerType: "B2B", clientId: "" }));
                            setClientSearchQuery("");
                          }}
                          className={`py-2 px-3 sm:px-4 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                            isB2BMode
                              ? "bg-brand text-white shadow-xs"
                              : "text-text-secondary hover:text-text-primary hover:bg-gray-100"
                          }`}
                        >
                          <Building2 size={14} className="shrink-0" />
                          <span className="whitespace-nowrap">B2B (Corporate / شركات)</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-text-primary">
                        {isB2BMode ? "Step 2: Select Company (اختيار الشركة - B2B)" : "Step 2: Select Customer (اختيار العميل)"}
                      </h2>
                      <p className="text-xs text-text-muted mt-0.5">
                        {isB2BMode
                          ? "Select an existing company or add a new company name directly (no ID or license scan required)"
                          : "Click a customer card to select, or register a new one"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <div className="relative flex-1 sm:w-64">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
                        <input
                          type="text"
                          placeholder={
                            isB2BMode
                              ? (isDriverRole ? "Search by company name, TRN..." : "Search by company name, phone, TRN...")
                              : (isDriverRole ? "Search by name, national ID..." : "Search by name, phone, national ID...")
                          }
                          value={clientSearchQuery}
                          onChange={(e) => setClientSearchQuery(e.target.value)}
                          className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
                        />
                      </div>
                      {isB2BMode ? (
                        <button
                          type="button"
                          onClick={() => setIsCompanyModalOpen(true)}
                          className="px-3.5 py-2 bg-brand text-white rounded-xl text-xs font-semibold hover:bg-brand-dark transition-colors flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
                        >
                          <Building2 size={14} />
                          <span>+ New Company</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingForSecondDriver(false);
                            setIsClientModalOpen(true);
                          }}
                          className="px-3.5 py-2 bg-brand text-white rounded-xl text-xs font-semibold hover:bg-brand-dark transition-colors flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
                        >
                          <UserCheck size={14} />
                          <span>+ New Client</span>
                        </button>
                      )}
                      {/* Compact 2nd Driver Icon Button */}
                      <button
                        type="button"
                        onClick={() => setIsSelectSecondDriverModalOpen(true)}
                        className={`relative p-2 rounded-xl border transition-all cursor-pointer shrink-0 group ${
                          formData.additionalDriverName
                            ? "bg-red-50 border-red-300 text-red-700 hover:bg-red-100"
                            : "bg-gray-50 border-border text-text-muted hover:border-red-400 hover:text-red-600 hover:bg-red-50/50"
                        }`}
                        title={formData.additionalDriverName ? `2nd Driver: ${formData.additionalDriverName}` : "Add 2nd Driver (إضافة سائق ثاني)"}
                      >
                        <User size={16} />
                        <span className={`absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full text-white text-[9px] font-black flex items-center justify-center shadow-xs ${
                          formData.additionalDriverName ? "bg-red-600" : "bg-gray-400 group-hover:bg-red-600"
                        }`}>
                          2
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Selection Chips — only when someone is selected */}
                  {(selectedClientObj || formData.additionalDriverName) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedClientObj && (
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand/8 border border-brand/20">
                          <span className="w-5 h-5 rounded-full bg-brand text-white text-[9px] font-black flex items-center justify-center">
                            {isB2BMode ? <Building2 size={10} /> : "1"}
                          </span>
                          <span className="text-xs font-semibold text-text-primary truncate max-w-[140px]">
                            {selectedClientObj.companyName || selectedClientObj.name}
                          </span>
                          <CheckCircle2 size={13} className="text-brand shrink-0" />
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, clientId: "" }))}
                            className="text-gray-400 hover:text-red-600 transition-colors cursor-pointer ml-0.5"
                            title="Remove selected customer"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      )}
                      {formData.additionalDriverName && (
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-50 border border-red-200">
                          <span className="w-5 h-5 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center">2</span>
                          <span className="text-xs font-semibold text-text-primary truncate max-w-[140px]">{formData.additionalDriverName}</span>
                          {formData.additionalDriverLicense && (
                            <span className="text-[9px] font-mono text-red-700 bg-red-100 px-1.5 py-0.5 rounded">
                              {formData.additionalDriverLicense}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={handleRemoveSecondDriver}
                            className="text-red-400 hover:text-red-600 transition-colors cursor-pointer ml-0.5"
                            title="Remove second driver"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {!clientSearchQuery && typeFilteredClients.length > 6 && (
                    <p className="text-[11px] text-text-muted">
                      Showing latest 6 {isB2BMode ? "companies" : "customers"}. Use the search bar above to quickly find any other {isB2BMode ? "company" : "customer"}.
                    </p>
                  )}

                  {filteredClients.length === 0 ? (
                    <div className="text-center py-12 border-2 border-dashed border-border rounded-2xl bg-gray-50/50">
                      {isB2BMode ? (
                        <Building2 size={40} className="text-gray-300 mx-auto mb-3" />
                      ) : (
                        <User size={40} className="text-gray-300 mx-auto mb-3" />
                      )}
                      <p className="text-sm font-semibold text-text-primary">
                        {isB2BMode ? "No B2B companies found" : "No customers found"}
                      </p>
                      <p className="text-xs text-text-muted mt-1">
                        {isB2BMode
                          ? 'Click "+ New Company" to add the company name directly.'
                          : 'Click "+ New Client" to register the customer right away.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredClients.map((client) => {
                        const isSelected = formData.clientId === client._id;
                        const isClientCorp = client.customerType === "B2B" || client.clientType === "Corporate" || Boolean(client.companyName);
                        const displayName = client.companyName || client.name;
                        return (
                          <div
                            key={client._id}
                            onClick={() => setFormData(prev => ({ ...prev, clientId: isSelected ? "" : client._id }))}
                            className={`bg-card rounded-2xl border p-4 flex items-center justify-between transition-all cursor-pointer group card-hover ${
                              isSelected 
                                ? "border-brand bg-brand-light/20 ring-2 ring-brand/30 shadow-md" 
                                : "border-border shadow-sm hover:border-gray-300"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-full bg-brand/10 text-brand flex items-center justify-center font-bold text-sm shrink-0">
                                {isClientCorp ? <Building2 size={18} /> : (displayName?.charAt(0)?.toUpperCase() || "C")}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <h3 className="text-sm font-bold text-text-primary leading-snug truncate">{displayName}</h3>
                                  {isClientCorp && (
                                    <span className="text-[9px] font-bold uppercase tracking-wider bg-brand/10 text-brand px-1.5 py-0.5 rounded shrink-0">
                                      B2B
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-text-muted truncate">
                                  {isDriverRole
                                    ? (isClientCorp
                                        ? "Corporate Account"
                                        : (client.nationality ? `${client.clientType || "Client"} • ${client.nationality}` : (client.clientType || "Registered Client")))
                                    : (client.phone || (isClientCorp ? "Corporate Account" : "No phone"))}
                                </p>
                              </div>
                            </div>
                            {isSelected ? (
                              <span className="bg-brand text-white p-1 rounded-full shrink-0"><CheckCircle2 size={16} /></span>
                            ) : (
                              <div className="w-5 h-5 rounded-full border border-gray-300 group-hover:border-brand shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ==================== STEP 3: RENTAL DATA ==================== */}
              {currentStep === 3 && (
                <div className="space-y-6 animate-fade-in-up">
                  <div>
                    <h2 className="text-lg font-bold text-text-primary">Step 3: Rental Period &amp; Financial Terms</h2>
                    <p className="text-xs text-text-muted mt-0.5">Specify dates, locations, assign delivery/return drivers, and pricing</p>
                  </div>

                  {/* Rental Type & Customer Type Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white p-4 rounded-2xl border border-gray-200/80 shadow-xs">
                    {/* Rental Type: Daily vs Monthly */}
                    <div>
                      <label className="text-xs font-bold text-text-primary block mb-2 flex items-center justify-between">
                        <span>Rental Type (نوع الاستئجار)</span>
                        <span className="text-[11px] font-semibold text-brand">
                          {formData.rentalType === "Monthly" ? "Monthly Rate" : "Daily Rate"}
                        </span>
                      </label>
                      <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100/80 rounded-xl">
                        <button
                          type="button"
                          onClick={() => {
                            setFormData(prev => ({ ...prev, rentalType: "Daily" }));
                          }}
                          className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            formData.rentalType === "Daily"
                              ? "bg-brand text-white shadow-xs"
                              : "text-text-secondary hover:text-text-primary hover:bg-gray-200/60"
                          }`}
                        >
                          Daily / يومي
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const monthEnd = addDaysToISODate(formData.startDate, 30);
                            setFormData(prev => ({ 
                              ...prev, 
                              rentalType: "Monthly",
                              endDate: monthEnd,
                              collectionAmount: Math.round(prev.dailyRate * 30 * 100) / 100
                            }));
                          }}
                          className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            formData.rentalType === "Monthly"
                              ? "bg-brand text-white shadow-xs"
                              : "text-text-secondary hover:text-text-primary hover:bg-gray-200/60"
                          }`}
                        >
                          Monthly / شهري
                        </button>
                      </div>
                    </div>

                    {/* Customer Type: B2C vs B2B */}
                    <div>
                      <label className="text-xs font-bold text-text-primary block mb-2 flex items-center justify-between">
                        <span>Customer Type (نوع العميل)</span>
                        <span className="text-[11px] font-semibold text-brand">
                          {formData.customerType === "B2B" ? "Corporate Account" : "Individual (B2C)"}
                        </span>
                      </label>
                      <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100/80 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, customerType: "B2C" }))}
                          className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            formData.customerType === "B2C"
                              ? "bg-brand text-white shadow-xs"
                              : "text-text-secondary hover:text-text-primary hover:bg-gray-200/60"
                          }`}
                        >
                          B2C (Individual / فردي)
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, customerType: "B2B" }))}
                          className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            formData.customerType === "B2B"
                              ? "bg-brand text-white shadow-xs"
                              : "text-text-secondary hover:text-text-primary hover:bg-gray-200/60"
                          }`}
                        >
                          B2B (Corporate / شركات)
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* 1. Dates & Drivers */}
                    <div className="space-y-4 bg-gray-50/60 p-4 sm:p-5 rounded-2xl border border-gray-100">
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
                            value={formData.startDate} 
                            onChange={e => {
                              const newStart = e.target.value;
                              if (!newStart) return;

                              const prevDuration = calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime);

                              let resolvedEnd = formData.endDate;
                              if (newStart > formData.endDate) {
                                resolvedEnd = addDaysToISODate(newStart, prevDuration);
                              }

                              const days = calculateRentalDays(newStart, resolvedEnd, formData.checkoutTime, formData.checkinTime);
                              const rate = Number(formData.dailyRate) || 0;
                              setFormData(prev => ({
                                ...prev,
                                startDate: newStart,
                                endDate: resolvedEnd,
                                collectionAmount: rate * days,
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
                                value={formData.checkoutTime} 
                                onChange={e => {
                                  const nextCheckout = e.target.value;
                                  const days = calculateRentalDays(formData.startDate, formData.endDate, nextCheckout, formData.checkinTime);
                                  const rate = Number(formData.dailyRate) || 0;
                                  setFormData(prev => ({ ...prev, checkoutTime: nextCheckout, collectionAmount: rate * days }));
                                }} 
                                placeholder="e.g. 10:00 AM"
                                className="w-full p-2.5 pl-8 sm:pl-9 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium text-text-primary" 
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const nextCheckout = getCurrentFormattedTime();
                                const days = calculateRentalDays(formData.startDate, formData.endDate, nextCheckout, formData.checkinTime);
                                const rate = Number(formData.dailyRate) || 0;
                                setFormData(prev => ({ ...prev, checkoutTime: nextCheckout, collectionAmount: rate * days }));
                              }}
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
                            min={formData.startDate}
                            value={formData.endDate} 
                            onChange={e => {
                              const newEnd = e.target.value;
                              if (!newEnd) return;
                              const validEnd = newEnd < formData.startDate ? formData.startDate : newEnd;
                              const days = calculateRentalDays(formData.startDate, validEnd, formData.checkoutTime, formData.checkinTime);
                              const rate = Number(formData.dailyRate) || 0;
                              setFormData(prev => ({
                                ...prev,
                                endDate: validEnd,
                                collectionAmount: rate * days,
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
                                value={formData.checkinTime} 
                                onChange={e => {
                                  const nextCheckin = e.target.value;
                                  const days = calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, nextCheckin);
                                  const rate = Number(formData.dailyRate) || 0;
                                  setFormData(prev => ({ ...prev, checkinTime: nextCheckin, collectionAmount: rate * days }));
                                }} 
                                placeholder={formData.checkoutTime || "e.g. 10:00 AM"}
                                className="w-full p-2.5 pl-8 sm:pl-9 rounded-xl border border-border bg-white text-xs sm:text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-medium text-text-primary" 
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const nextCheckin = formData.checkoutTime || getCurrentFormattedTime();
                                const days = calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, nextCheckin);
                                const rate = Number(formData.dailyRate) || 0;
                                setFormData(prev => ({ ...prev, checkinTime: nextCheckin, collectionAmount: rate * days }));
                              }}
                              className="px-2.5 sm:px-3.5 py-2.5 bg-gray-100 hover:bg-gray-200 text-text-primary text-xs font-bold rounded-xl transition-all cursor-pointer shrink-0 border border-border flex items-center gap-1 shadow-2xs"
                              title="Same as checkout time"
                            >
                              <span>Same</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Rental Duration, Editable Days & Date Order Helper */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                        <span className="text-text-muted">
                          Rental Duration (مدة الإيجار):{" "}
                          <strong className="text-brand font-bold">
                            {formatRentalDuration(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime)}
                          </strong>
                        </span>
                        <RentalDaysControl
                          days={calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime)}
                          onChange={(nextDays) => {
                            const nextEnd = computeEndDateForRentalDays(formData.startDate, nextDays, formData.checkoutTime, formData.checkinTime);
                            const actualDays = calculateRentalDays(formData.startDate, nextEnd, formData.checkoutTime, formData.checkinTime);
                            const rate = Number(formData.dailyRate) || 0;
                            setFormData(prev => ({
                              ...prev,
                              rentalType: actualDays >= 30 ? "Monthly" : "Daily",
                              endDate: nextEnd,
                              collectionAmount: rate > 0 ? Math.round(rate * actualDays * 100) / 100 : prev.collectionAmount,
                            }));
                          }}
                        />
                        {formData.startDate > formData.endDate && (
                          <span className="text-red-600 font-bold flex items-center gap-1 animate-pulse">
                            <AlertCircle size={13} />
                            <span>Expected End Date cannot be before Start Date</span>
                          </span>
                        )}
                      </div>

                      {/* Conflict Alert Banner if selected vehicle is booked for these dates & times */}
                      {(() => {
                        const conflict = selectedVehicleObj ? getUnitConflict(selectedVehicleObj, formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime) : null;
                        if (!conflict || conflict.reason !== "Booked") return null;
                        const conflictStart = formatDateWords(conflict.startDate);
                        const conflictEnd = formatDateWords(conflict.endDate);
                        const returnHour = conflict.returnTime || "10:00 AM";

                        const isTurnoverConflict = formatDateToInput(formData.startDate) === formatDateToInput(conflict.endDate);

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
                                This car (<strong className="font-semibold">{selectedVehicleObj.make} {selectedVehicleObj.model} - {selectedVehicleObj.plate}</strong>) is already booked from <span className="font-semibold underline">{conflictStart}</span> until <span className="font-semibold underline">{conflictEnd}</span> at <span className="font-semibold underline">{returnHour}</span>.
                                {isTurnoverConflict ? (
                                  <> Please select a <strong>Checkout Time (وقت الاستلام)</strong> after <strong>{returnHour}</strong> or pick another vehicle.</>
                                ) : (
                                  <> Please choose different dates or pick another vehicle.</>
                                )}
                              </p>
                            </div>
                          </div>
                        );
                      })()}

                      <div>
                        <label className="text-xs font-semibold text-text-secondary block mb-1">
                          Assign Delivery Driver (سائق تسليم السيارة للعميل)
                        </label>
                        {isDriverRole ? (
                          <div className="p-3.5 rounded-xl border border-brand/30 bg-brand/5 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-brand text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                                {(currentDriver?.name || session?.user?.name || "D").charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <p className="text-xs font-bold text-text-primary">
                                  {currentDriver?.name || session?.user?.name || "You (Logged-in Driver)"}
                                </p>
                                <p className="text-[11px] text-brand font-semibold">
                                  Assigned to you automatically (تم اختيارك تلقائياً)
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] bg-brand text-white px-2.5 py-1 rounded-full font-bold shadow-2xs">
                              Auto-Selected / محدد
                            </span>
                          </div>
                        ) : (
                          <select
                            value={formData.deliveryDriverId}
                            onChange={e => setFormData({...formData, deliveryDriverId: e.target.value, driverId: e.target.value})}
                            className="w-full p-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none cursor-pointer"
                          >
                            <option value="">-- Select Delivery Driver (or Client Self-Pickup) --</option>
                            {drivers.map(d => (
                              <option key={d._id || d.userId} value={d._id || d.userId}>
                                {d.name} {d.phone ? `(${d.phone})` : ""}
                              </option>
                            ))}
                          </select>
                        )}
                        <p className="text-[11px] text-text-muted mt-1">
                          {isDriverRole 
                            ? "As a driver, you are automatically assigned to this delivery. You cannot select any other driver." 
                            : `The assigned driver will be notified to take and deliver the vehicle to the customer at ${formData.checkoutTime || "10:00 AM"}.`}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-text-secondary block mb-1">
                          Assign Return Driver (سائق استلام السيارة من العميل)
                        </label>
                        <select
                          value={formData.returnDriverId}
                          onChange={e => setFormData({...formData, returnDriverId: e.target.value})}
                          className="w-full p-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none cursor-pointer"
                        >
                          <option value="">-- Select Return Driver (or Client Self-Return) --</option>
                          {drivers.map(d => (
                            <option key={d._id || d.userId} value={d._id || d.userId}>
                              {d.name} {d.phone ? `(${d.phone})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="pt-2">
                        <label className="text-xs font-semibold text-text-secondary block mb-1 flex items-center gap-1">
                          <MapPin size={13} className="text-emerald-600" /> Handover Location (مكان التسليم)
                        </label>
                        <input 
                          type="text" 
                          value={formData.pickupLocation} 
                          onChange={e => setFormData({...formData, pickupLocation: e.target.value})} 
                          placeholder="e.g. Main Office, Oran Airport, Hotel..."
                          className="w-full p-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none" 
                        />
                      </div>

                      {/* Kilometrage & Fuel Level */}
                      <div className="pt-2 border-t border-gray-200/70 space-y-3">
                        <div>
                          <label className="text-xs font-semibold text-text-secondary block mb-1 flex items-center justify-between">
                            <span className="flex items-center gap-1">
                              <Gauge size={13} className="text-brand" />
                              <span>Kilometrage / Odometer (عداد الكيلومترات عند التسليم)</span>
                            </span>
                            {selectedVehicleObj && (
                              <span className="text-[11px] text-text-muted">
                                Vehicle registered: {selectedVehicleObj.mileage || 0} km
                              </span>
                            )}
                          </label>
                          <div className="relative">
                            <input 
                              type="number" 
                              value={formData.checkoutMileage === 0 ? "" : formData.checkoutMileage} 
                              onChange={e => setFormData({...formData, checkoutMileage: Number(e.target.value)})} 
                              placeholder="e.g. 15000"
                              className="w-full p-2.5 pr-12 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-bold text-text-primary" 
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                              KM
                            </span>
                          </div>
                        </div>

                      </div>
                    </div>

                    {/* 2. Rates & Deposit */}
                    <div className="space-y-4 bg-gray-50/60 p-5 rounded-2xl border border-gray-100">
                      <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                        <DollarSign size={16} className="text-brand" /> Collection Amount &amp; Deposit
                      </h3>

                      <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                        <div>
                          <label className="text-xs font-semibold text-text-secondary block mb-1 truncate" title="Daily Rate">
                            Daily Rate
                          </label>
                          <div className="relative">
                            <input 
                              type="number" 
                              value={formData.dailyRate === 0 ? "" : formData.dailyRate} 
                              onChange={e => {
                                const val = Number(e.target.value);
                                const days = calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime);
                                setFormData(prev => ({
                                  ...prev, 
                                  dailyRate: val,
                                  collectionAmount: days > 0 ? Math.round(val * days * 100) / 100 : val
                                }));
                              }} 
                              placeholder="e.g. 50"
                              className="w-full px-3 py-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-bold text-text-primary" 
                            />
                          </div>
                          <span className="text-[11px] text-text-muted mt-0.5 block truncate">
                            {formData.unitId ? `Base vehicle rate (/day)` : "Daily rental rate"}
                          </span>
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-text-secondary block mb-1 truncate" title="Collection Amount">
                            Collection Amount <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <input 
                              type="number" 
                              value={formData.collectionAmount === 0 ? "" : formData.collectionAmount} 
                              onChange={e => {
                                const val = Number(e.target.value);
                                const days = calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime);
                                setFormData(prev => ({
                                  ...prev, 
                                  collectionAmount: val,
                                  dailyRate: days > 0 && val > 0 ? Math.round((val / days) * 100) / 100 : prev.dailyRate
                                }));
                              }} 
                              placeholder="e.g. 350"
                              className="w-full px-3 py-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-bold text-text-primary" 
                            />
                          </div>
                          <span className="text-[11px] text-text-muted mt-0.5 block truncate">
                            Calculated: {formData.dailyRate || 0} × {calculateRentalDays(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime)}d (editable)
                          </span>
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-emerald-800 block mb-1 truncate" title="Advance">
                            Advance
                          </label>
                          <div className="relative">
                            <input 
                              type="number" 
                              value={formData.advancePayment === 0 ? "" : formData.advancePayment} 
                              onChange={e => {
                                const val = Number(e.target.value);
                                const extraCharges = (Number(formData.babySeatFees) || 0) + (Number(formData.deliveryCharges) || 0);
                                const totalRent = Number(formData.collectionAmount || 0) + extraCharges;
                                setFormData(prev => ({ 
                                  ...prev, 
                                  advancePayment: val,
                                  paymentStatus: val >= totalRent ? "Paid" : (val > 0 ? "Partial" : "Pending")
                                }));
                              }} 
                              placeholder="0"
                              className="w-full px-3 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-600 outline-none font-bold text-emerald-950" 
                            />
                          </div>
                          <span className="text-[11px] text-emerald-700/80 mt-0.5 block truncate">
                            Paid upfront now
                          </span>
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-text-secondary block mb-1 truncate" title="Deposit Amount">
                            Deposit Amount
                          </label>
                          <div className="relative">
                            <input 
                              type="number" 
                              value={formData.depositAmount === 0 ? "" : formData.depositAmount} 
                              onChange={e => {
                                const val = Number(e.target.value);
                                setFormData(prev => ({ ...prev, depositAmount: val }));
                              }} 
                              placeholder="0"
                              className="w-full px-3 py-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none font-bold text-text-primary" 
                            />
                          </div>
                          <span className="text-[11px] text-text-muted mt-0.5 block truncate">
                            {formData.deliveryDriverId || formData.deliveryCharges > 0 
                              ? "Driver collects upon car delivery" 
                              : "Collected at shop counter"}
                          </span>
                        </div>
                      </div>

                      {/* Total Handover Collection Card */}
                      {(() => {
                        const extraCharges = (Number(formData.babySeatFees) || 0) + (Number(formData.deliveryCharges) || 0);
                        const totalCharges = Number(formData.collectionAmount || 0) + extraCharges;
                        const advancePaid = Number(formData.advancePayment || 0);
                        const remainingToCollect = Math.max(0, totalCharges - advancePaid);
                        return (
                          <div className="bg-brand/5 p-4 rounded-2xl border border-brand/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div>
                              <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary block">
                                Remaining to Collect on Handover
                              </span>
                              <p className="text-xs text-text-muted mt-0.5">
                                Total Charges: AED {totalCharges}
                                {advancePaid > 0 ? ` - Prepaid Advance: AED ${advancePaid}` : ""}
                                {formData.deliveryCharges > 0 ? ` (inc. Delivery AED ${formData.deliveryCharges})` : ""}
                                {formData.babySeatFees > 0 ? ` (inc. Baby Seat AED ${formData.babySeatFees})` : ""}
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
                        );
                      })()}

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-semibold text-text-secondary block mb-1">Daily KM Limit</label>
                          <input 
                            type="number" 
                            value={formData.dailyKmLimit} 
                            onChange={e => {
                              hasManuallyEditedKmRef.current = true;
                              setFormData({...formData, dailyKmLimit: Number(e.target.value)});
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
                            value={formData.pricePerExtraKm} 
                            onChange={e => {
                              hasManuallyEditedKmRef.current = true;
                              setFormData({...formData, pricePerExtraKm: Number(e.target.value)});
                            }} 
                            placeholder="0"
                            className="w-full p-2.5 rounded-xl border border-border bg-white text-sm focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none" 
                          />
                          <span className="text-[10px] text-text-muted mt-0.5 block">From car info (AED / extra km)</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div>
                          <label className="text-xs font-semibold text-text-secondary block mb-1">Baby Seat Fee</label>
                          <input 
                            type="number" 
                            value={formData.babySeatFees} 
                            onChange={e => setFormData({...formData, babySeatFees: Number(e.target.value)})} 
                            className="w-full p-2.5 rounded-xl border border-border bg-white text-sm outline-none" 
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-text-secondary block mb-1">Delivery Charge</label>
                          <input 
                            type="number" 
                            value={formData.deliveryCharges} 
                            onChange={e => setFormData({...formData, deliveryCharges: Number(e.target.value)})} 
                            className="w-full p-2.5 rounded-xl border border-border bg-white text-sm outline-none" 
                          />
                        </div>
                      </div>

                      {/* Payment Method Selector (1, 2, or 3 methods) */}
                      {(() => {
                        const extraCharges = (Number(formData.babySeatFees) || 0) + (Number(formData.deliveryCharges) || 0);
                        const totalCharges = Number(formData.collectionAmount || 0) + extraCharges;
                        const advancePaid = Number(formData.advancePayment || 0);
                        const remainingToCollect = Math.max(0, totalCharges - advancePaid);
                        const depositAmount = Number(formData.depositAmount || 0);
                        const totalHandoverDue = remainingToCollect + depositAmount;
                        return (
                          <PaymentMethodSelector
                            value={formData.paymentMethod}
                            onChange={(val) => setFormData({ ...formData, paymentMethod: val })}
                            totalAmount={totalHandoverDue}
                            totalLabel="Total Due (Collection + Deposit)"
                            label="Payment Method / طريقة الدفع"
                          />
                        );
                      })()}


                      <div>
                        <label className="text-xs font-semibold text-text-secondary block mb-1">
                          Driver Instructions / Remarks (تعليمات للسائق)
                        </label>
                        <textarea 
                          rows={2}
                          value={formData.notes} 
                          onChange={e => setFormData({...formData, notes: e.target.value})} 
                          placeholder="Special instructions for driver (e.g. handover details, client preferences)..."
                          className="w-full p-2.5 rounded-xl border border-border bg-white text-xs outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand resize-none" 
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== STEP 4: REVIEW & FINALIZE ==================== */}
              {currentStep === 4 && (
                <div className="space-y-6 animate-fade-in-up">
                  <div>
                    <h2 className="text-lg font-bold text-text-primary">
                      {contractToEdit ? "Step 4: Review Contract Terms & Save" : "Step 4: Review Booking & Confirm"}
                    </h2>
                    <p className="text-xs text-text-muted mt-0.5">
                      {contractToEdit ? "Verify agreement details and update terms" : "Confirm agreement details and sign before creating booking"}
                    </p>
                  </div>

                  <div className="bg-gray-50/70 rounded-xl sm:rounded-2xl p-3 sm:p-5 md:p-6 border border-border space-y-3.5 sm:space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-2xs">
                        <span className="text-text-muted text-[11px] sm:text-xs block mb-0.5 sm:mb-1">Customer</span>
                        <strong className="text-text-primary text-sm font-bold block truncate">{selectedClientObj?.name || "N/A"}</strong>
                        {!isDriverRole && selectedClientObj?.phone && (
                          <span className="text-xs text-text-muted block truncate">{selectedClientObj.phone}</span>
                        )}
                      </div>
                      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-2xs">
                        <span className="text-text-muted text-[11px] sm:text-xs block mb-0.5 sm:mb-1">Vehicle</span>
                        <strong className="text-text-primary text-sm font-bold block truncate">
                          {selectedVehicleObj ? `${selectedVehicleObj.make} ${selectedVehicleObj.model}` : "N/A"}
                        </strong>
                        <span className="text-xs text-text-muted font-mono block">{selectedVehicleObj?.plate || ""}</span>
                      </div>
                      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-2xs">
                        <span className="text-text-muted text-[11px] sm:text-xs block mb-0.5 sm:mb-1">Assigned Driver</span>
                        <strong className="text-text-primary text-sm font-bold block truncate">
                          {selectedDeliveryDriverObj ? selectedDeliveryDriverObj.name : "Self-Drive (Client Picks Up)"}
                        </strong>
                        <span className="text-xs text-text-muted block truncate">
                          {selectedDeliveryDriverObj ? (selectedDeliveryDriverObj.email || selectedDeliveryDriverObj.phone || "Assigned Driver") : "No driver assigned"}
                        </span>
                      </div>
                      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-2xs">
                        <span className="text-text-muted text-[11px] sm:text-xs block mb-0.5 sm:mb-1">Handover Location</span>
                        <strong className="text-text-primary text-xs font-bold block truncate" title={formData.pickupLocation}>
                          {formData.pickupLocation || "Main Office"}
                        </strong>
                      </div>
                    </div>

                    {/* Second Driver — if added */}
                    {formData.additionalDriverName && (
                      <div className="bg-emerald-50/70 p-3.5 sm:p-4 rounded-xl border border-emerald-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-xs sm:text-sm shrink-0">
                            2
                          </div>
                          <div>
                            <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                              Authorized Second Driver (السائق الثاني المصرح له)
                            </span>
                            <strong className="text-sm font-bold text-text-primary block">
                              {formData.additionalDriverName}
                            </strong>
                            <div className="flex items-center gap-2 text-xs text-text-muted mt-0.5 flex-wrap">
                              {!isDriverRole && (
                                <span>{formData.additionalDriverPhone || "No phone"}</span>
                              )}
                              {formData.additionalDriverLicense && (
                                <span className="font-mono text-[10px] text-emerald-700 bg-white px-1.5 py-0.2 rounded border border-emerald-200">
                                  {formData.additionalDriverLicense}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] bg-emerald-100 text-emerald-800 font-semibold px-2.5 py-1 rounded-full self-start sm:self-auto">
                          Coverage Included
                        </span>
                      </div>
                    )}

                    <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-gray-100 shadow-2xs grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-center">
                      <div className="space-y-1 sm:space-y-2 text-xs">
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1 border-b border-gray-100">
                          <span className="text-text-muted font-medium">Rental Period:</span>
                          <span className="font-semibold text-text-primary text-xs sm:text-right break-words">{formData.startDate} to {formData.endDate} (Expected, {formatRentalDuration(formData.startDate, formData.endDate, formData.checkoutTime, formData.checkinTime)})</span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1 border-b border-gray-100">
                          <span className="text-text-muted font-medium">Scheduled Delivery Time:</span>
                          <span className="font-bold text-brand">{formData.checkoutTime}</span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1 border-b border-gray-100">
                          <span className="text-text-muted font-medium">Rental Collection Amount:</span>
                          <span className="font-bold text-text-primary flex flex-wrap items-center gap-1">
                            <span>AED {formData.collectionAmount}</span>
                            <span className="text-text-muted font-normal text-[11px]">(~AED {formData.dailyRate}/day)</span>
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1 border-b border-gray-100">
                          <span className="text-text-muted font-medium">Initial Fuel &amp; Odometer:</span>
                          <span className="font-bold text-text-primary flex flex-wrap items-center gap-1.5">
                            <span className="text-emerald-600 font-bold">{formData.checkoutFuelLevel || 100}% Fuel</span>
                            {formData.checkoutMileage > 0 && (
                              <span className="text-gray-500 font-normal">({formData.checkoutMileage.toLocaleString()} km)</span>
                            )}
                          </span>
                        </div>
                        {formData.deliveryCharges > 0 && (
                          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1 border-b border-gray-100">
                            <span className="text-text-muted font-medium">Delivery Fee:</span>
                            <span className="font-semibold text-text-primary">AED {formData.deliveryCharges}</span>
                          </div>
                        )}
                        {formData.babySeatFees > 0 && (
                          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1 border-b border-gray-100">
                            <span className="text-text-muted font-medium">Baby Seat Fee:</span>
                            <span className="font-semibold text-text-primary">AED {formData.babySeatFees}</span>
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 sm:gap-2 py-2 sm:py-1 border-b border-gray-100">
                          <span className="text-text-muted font-medium">Expected Deposit:</span>
                          <span className="font-bold text-emerald-600 flex flex-wrap items-center gap-1">
                            <span>AED {formData.depositAmount}</span>
                            <span className="text-xs text-text-muted font-normal">
                              {formData.deliveryDriverId || formData.deliveryCharges > 0 ? "(Collected upon delivery)" : "(Collected at shop)"}
                            </span>
                          </span>
                        </div>
                        {Number(formData.advancePayment || 0) > 0 && (
                          <div className="flex justify-between py-2 border-b border-gray-100 bg-emerald-50/50 px-2.5 rounded-lg items-center">
                            <span className="text-emerald-800 font-bold text-xs">Prepaid Advance:</span>
                            <span className="font-black text-emerald-700 text-xs">- AED {formData.advancePayment}</span>
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-2.5 border-b border-gray-100 bg-brand/5 px-3 rounded-xl gap-2 sm:gap-4">
                          <div className="min-w-0">
                            <span className="font-bold text-brand block text-xs sm:text-sm">
                              {Number(formData.advancePayment || 0) > 0 
                                ? "Remaining Handover Collection:" 
                                : "Total Handover Collection:"}
                            </span>
                            <span className="text-[11px] text-text-muted block">
                              {Number(formData.advancePayment || 0) > 0 
                                ? `Total AED ${Number(formData.collectionAmount || 0) + Number(formData.deliveryCharges || 0)} - Advance AED ${formData.advancePayment}`
                                : `Collection Price ${formData.deliveryCharges > 0 ? "+ Delivery" : ""}`}
                            </span>
                          </div>
                          <span className="text-base sm:text-lg font-black text-brand shrink-0">
                            AED {Math.max(0, (Number(formData.collectionAmount || 0) + Number(formData.deliveryCharges || 0)) - Number(formData.advancePayment || 0))}
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start sm:items-center py-2 border-b border-gray-100 gap-1.5 sm:gap-2">
                          <span className="text-text-muted font-medium">Payment Method &amp; Status:</span>
                          <span className="font-semibold text-text-primary flex flex-wrap items-center gap-1.5">
                            {formData.paymentMethod?.includes("Crypto") && <Coins size={14} className="text-amber-600 shrink-0" />}
                            {formData.paymentMethod?.includes("Card") && <CreditCard size={14} className="text-blue-600 shrink-0" />}
                            {formData.paymentMethod?.includes("Cash") && <Banknote size={14} className="text-emerald-600 shrink-0" />}
                            <span>{formData.paymentMethod}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              formData.paymentStatus === "Paid" 
                                ? "bg-emerald-100 text-emerald-800" 
                                : formData.paymentStatus === "Partial" || Number(formData.advancePayment || 0) > 0
                                ? "bg-blue-100 text-blue-800"
                                : "bg-amber-100 text-amber-800"
                            }`}>
                              {formData.paymentStatus === "Paid" ? "Paid" : (Number(formData.advancePayment || 0) > 0 ? "Advance Paid (Partial)" : "Pending")}
                            </span>
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 py-2">
                          <span className="text-text-muted font-medium">Mileage Limit:</span>
                          <span className="font-semibold text-text-primary text-xs sm:text-right">
                            {formData.dailyKmLimit ? `${formData.dailyKmLimit} km/day (+AED ${formData.pricePerExtraKm}/km)` : "Unlimited mileage"}
                          </span>
                        </div>
                      </div>

                      <div className="bg-brand/5 p-4 rounded-xl border border-brand/20 text-center">
                        <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider block mb-1">
                          Total Rental Amount
                        </span>
                        <span className="text-3xl font-black text-brand">AED {calculatedTotalRent.toFixed(2)}</span>
                        <span className="text-[11px] text-text-muted block mt-1">
                          Total rental charges (deposit of AED {formData.depositAmount} held separately upon handover)
                        </span>
                      </div>
                    </div>

                    {/* Existing Inspection Photos in Edit Mode */}
                    {contractToEdit && Array.isArray(contractToEdit?.inspectionPhotos) && contractToEdit.inspectionPhotos.some(Boolean) && (
                      <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-2xs space-y-3">
                        <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                          <Camera size={14} className="text-brand" />
                          Handover Vehicle Inspection ({contractToEdit.inspectionPhotos.filter(Boolean).length}/8 photos)
                        </span>
                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                          {contractToEdit.inspectionPhotos.map((url: string, idx: number) => (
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

                    {/* Signatures */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Show existing customer signature in edit mode if present */}
                      {contractToEdit?.customerSignature && (
                        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-2xs space-y-2">
                          <label className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                            <PenTool size={14} className="text-brand" />
                            Customer Signature (توقيع العميل المسجل)
                          </label>
                          <div className="h-32 border border-gray-200 rounded-xl p-2 bg-gray-50 flex items-center justify-center">
                            <img src={contractToEdit.customerSignature} alt="Customer Signature" className="max-h-full max-w-full object-contain" />
                          </div>
                        </div>
                      )}

                      {/* Admin / Company Official Stamp & Signature Box */}
                      <div className={`bg-white p-4 rounded-xl border border-gray-100 shadow-2xs space-y-2 ${!contractToEdit?.customerSignature ? "md:col-span-2" : ""}`}>
                        <label className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                          <ShieldCheck size={16} className="text-blue-600 shrink-0" />
                          <span>Company Stamp &amp; Signature (الختم والتوقيع الرسمي للإدارة)</span>
                        </label>

                        <div className="border-2 border-dashed border-gray-200 rounded-xl overflow-hidden bg-gradient-to-b from-gray-50/70 to-white flex items-center justify-center p-3 h-36 relative shadow-inner">
                          <img 
                            src={adminSignatureData || "/images/admin-signature.png"} 
                            alt="Leon Car Rental Official Stamp & Signature" 
                            className="max-h-full max-w-full object-contain filter drop-shadow-sm select-none" 
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

        </div>

        {/* ================= MODAL FOOTER (MATCHES BOOKINGS/NEW) ================= */}
        <div className="flex items-center justify-between border-t border-border p-3.5 sm:p-6 bg-white shrink-0">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl border border-border text-text-secondary hover:bg-gray-50 text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeft size={16} />
              Previous Step
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-border text-text-secondary hover:bg-gray-50 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
          )}

          {currentStep < STEPS.length ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              <span>Next Step</span>
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 transition-colors shadow-md disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Saving Contract...</span>
                </>
              ) : (
                <>
                  <CheckCircle size={18} />
                  <span>{contractToEdit ? "Update Contract Terms" : "Confirm & Create Booking"}</span>
                </>
              )}
            </button>
          )}
        </div>

      </div>

      {/* Embedded Create Client Modal */}
      <CreateClientModal
        isOpen={isClientModalOpen}
        onClose={() => {
          setIsClientModalOpen(false);
          setIsAddingForSecondDriver(false);
        }}
        onSuccess={handleClientModalSuccess}
      />

      {/* Embedded Create Company Modal (B2B — only company name required) */}
      <CreateCompanyModal
        isOpen={isCompanyModalOpen}
        onClose={() => setIsCompanyModalOpen(false)}
        onSuccess={handleCompanyModalSuccess}
      />

      {/* Embedded Select Second Driver Modal */}
      <SelectSecondDriverModal
        isOpen={isSelectSecondDriverModalOpen}
        onClose={() => setIsSelectSecondDriverModalOpen(false)}
        clients={clients}
        primaryClientId={formData.clientId}
        selectedSecondDriverClientId={secondDriverClient?._id || null}
        hideClientPhone={isDriverRole}
        onSelectSecondDriver={handleSelectSecondDriver}
        onOpenCreateClientModal={() => {
          setIsAddingForSecondDriver(true);
          setIsClientModalOpen(true);
        }}
      />
    </div>
  );
}
