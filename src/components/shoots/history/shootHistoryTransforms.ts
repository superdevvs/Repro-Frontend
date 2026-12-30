import { normalizeShootFeaturedHomepage } from '@/context/shootFeaturedNormalization'
import { parseShootStandingEditorNotes } from '@/utils/standingEditorNotes';
import { normalizeActiveShootWork } from '@/utils/activeShootWork';
import { shootAutoDeliveryFields } from '@/utils/shootAutoDelivery';
import { getStateFullName } from '@/utils/stateUtils'
import { normalizeShootActionRequests } from '@/utils/shootActionRequests'
import { normalizeShootPaymentSummary } from '@/utils/shootPaymentSummary'
import {
  getShootInvoiceAdjustmentTotal,
  isInvoiceAdjustmentServiceItem,
} from '@/utils/shootServiceItems'
import {
  BracketMode,
  ShootAction,
  ShootData,
  ShootEditorAssignment,
  ShootFileData,
  ShootServiceEditor,
  ShootServiceObject,
} from '@/types/shoots'
import { FilterCollections } from './shootHistoryUtils'
import {
  ShootMapCoordinates,
  toValidMapCoordinates,
} from './shootHistoryCoordinates'

const toStringValue = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback)
const toNumberValue = (value: unknown, fallback = 0): number => {
  if (typeof value === 'number' && !Number.isNaN(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isNaN(parsed) ? fallback : parsed
  }
  return fallback
}
const toOptionalNumberValue = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}
const toBooleanValue = (value: unknown, fallback = false): boolean => {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') return value.toLowerCase() === 'true'
  return fallback
}
const toObjectValue = <T extends Record<string, unknown>>(value: unknown): T | undefined => (value && typeof value === 'object' ? (value as T) : undefined)
const toArrayValue = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : [])
const toOptionalString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}
const toOptionalIdString = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined
  const normalized = String(value).trim()
  return normalized ? normalized : undefined
}
const toOptionalIsoString = (value: unknown): string | undefined => {
  if (typeof value === 'string' && value.trim()) return value
  return undefined
}
const firstValidCoordinatePair = (
  pairs: Array<readonly [latitude: unknown, longitude: unknown]>,
): ShootMapCoordinates | undefined => {
  for (const [latitude, longitude] of pairs) {
    const coordinates = toValidMapCoordinates(latitude, longitude)
    if (coordinates) return coordinates
  }

  return undefined
}
const toServiceObjectValue = (value: unknown) =>
  toObjectValue<{ name?: string; label?: string; service_name?: string }>(value)
const getServiceLabel = (value: unknown): string => {
  if (typeof value === 'string') return value

  const service = toServiceObjectValue(value)
  return service?.name ?? service?.label ?? service?.service_name ?? String(value)
}
const normalizeBracketMode = (value: unknown): BracketMode => {
  if (value === 3 || value === 5) return value
  return null
}

const normalizeServicePerson = (value: unknown): ShootServiceEditor | null => {
  const person = toObjectValue<Record<string, unknown>>(value)
  if (!person) return null

  const id = toOptionalIdString(person.id)
  const name =
    toOptionalString(person.name) ??
    toOptionalString(person.full_name) ??
    toOptionalString(person.display_name)

  if (!id && !name) return null

  return {
    id,
    name: name ?? `User #${id}`,
    avatar: toOptionalString(person.avatar) ?? toOptionalString(person.profile_image),
    email: toOptionalString(person.email),
  }
}

const normalizeEditorAssignments = (value: unknown): ShootEditorAssignment[] =>
  toArrayValue<Record<string, unknown>>(value).map((assignment) => ({
    lane: toOptionalString(assignment.lane) ?? 'photo',
    label: toOptionalString(assignment.label),
    editorId:
      toOptionalIdString(assignment.editor_id) ??
      toOptionalIdString(toObjectValue<Record<string, unknown>>(assignment.editor)?.id),
    editor: normalizeServicePerson(assignment.editor),
    serviceIds: toArrayValue<unknown>(assignment.service_ids)
      .map((id) => toOptionalIdString(id))
      .filter((id): id is string => Boolean(id)),
    serviceNames: toArrayValue<unknown>(assignment.service_names)
      .map((name) => toOptionalString(name))
      .filter((name): name is string => Boolean(name)),
    ready: toBooleanValue(assignment.ready),
    readyAt: toOptionalIsoString(assignment.ready_at),
  }))

const resolveHoldStatusValue = (item: Record<string, unknown>): string | undefined => {
  const extraData = toObjectValue<Record<string, unknown>>(item.extraData)
    ?? toObjectValue<Record<string, unknown>>(item.extra_data)
    ?? {}

  return toOptionalString(
    item.hold_status
    ?? item.holdStatus
    ?? item.status_at_hold
    ?? item.statusAtHold
    ?? item.status_before_hold
    ?? item.statusBeforeHold
    ?? item.previous_status
    ?? item.previousStatus
    ?? item.previous_workflow_status
    ?? item.previousWorkflowStatus
    ?? item.workflow_status_at_hold
    ?? item.workflowStatusAtHold
    ?? extraData.hold_status
    ?? extraData.holdStatus
    ?? extraData.status_at_hold
    ?? extraData.statusAtHold
    ?? extraData.status_before_hold
    ?? extraData.statusBeforeHold
    ?? extraData.previous_status
    ?? extraData.previousStatus
    ?? extraData.previous_workflow_status
    ?? extraData.previousWorkflowStatus
    ?? extraData.workflow_status_at_hold
    ?? extraData.workflowStatusAtHold,
  )
}

const getEditingNotes = (notes: ShootData['notes']): string | undefined => {
  if (!notes || typeof notes === 'string') return undefined
  return toOptionalString((notes as { editingNotes?: unknown }).editingNotes)
}

export const deriveFilterOptionsFromShoots = (shoots: ShootData[]): FilterCollections => {
  const clientMap = new Map<string, string>()
  const photographerMap = new Map<string, string>()
  const serviceSet = new Set<string>()

  shoots.forEach((shoot) => {
    if (shoot.client?.name) clientMap.set(String(shoot.client.id ?? shoot.client.name), shoot.client.name)
    if (shoot.photographer?.name) photographerMap.set(String(shoot.photographer.id ?? shoot.photographer.name), shoot.photographer.name)
    const services = Array.isArray(shoot.services) ? shoot.services : []
    services.forEach((service) => {
      const normalized = getServiceLabel(service)
      if (normalized) serviceSet.add(normalized)
    })
  })

  return {
    clients: Array.from(clientMap.entries()).map(([id, name]) => ({ id, name })),
    photographers: Array.from(photographerMap.entries()).map(([id, name]) => ({ id, name })),
    services: Array.from(serviceSet).sort(),
  }
}

export const mapShootApiToShootData = (item: Record<string, unknown>): ShootData => {
  let servicesArray: unknown[] = []
  if (item.services) {
    if (Array.isArray(item.services)) {
      servicesArray = item.services
    } else {
      const nestedServices = toObjectValue<{ data?: unknown }>(item.services)
      if (nestedServices && Array.isArray(nestedServices.data)) {
        servicesArray = nestedServices.data
      }
    }
  }
  if (servicesArray.length === 0) {
    const packageDetails = toObjectValue<{ servicesIncluded?: string[] }>(item.package) ?? toObjectValue<{ servicesIncluded?: string[] }>(item.package_details) ?? {}
    if (Array.isArray(packageDetails.servicesIncluded)) {
      servicesArray = packageDetails.servicesIncluded
    }
  }

  const explicitServiceLabels = toArrayValue<unknown>(item.services_list ?? item.servicesList)
  const rawServiceItems = toArrayValue<Record<string, unknown>>(item.serviceItems ?? item.service_items)
  const adjustmentLabels = rawServiceItems
    .filter(isInvoiceAdjustmentServiceItem)
    .map(getServiceLabel)
    .filter(Boolean) as string[]
  const serviceValues = Array.from(new Set([
    ...(explicitServiceLabels.length > 0 ? explicitServiceLabels : servicesArray)
      .map(getServiceLabel)
      .filter(Boolean) as string[],
    ...adjustmentLabels,
  ]))

  const address = toStringValue(item.address)
  const city = toStringValue(item.city)
  const state = toStringValue(item.state)
  const zip = toStringValue(item.zip)
  const fallbackFull = [address, city, getStateFullName(state)].filter(Boolean).join(', ')
  const locationDetails = toObjectValue<Record<string, unknown>>(item.location)
  const propertyDetails = toObjectValue<Record<string, unknown>>(
    item.property_details ?? item.propertyDetails,
  )
  const fullAddress = toOptionalString(locationDetails?.fullAddress)
    ?? `${fallbackFull}${zip ? ` ${zip}` : ''}`
  const coordinates = firstValidCoordinatePair([
    [locationDetails?.latitude, locationDetails?.longitude],
    [locationDetails?.lat, locationDetails?.lng],
    [item.latitude, item.longitude],
    [item.lat, item.lng],
    [propertyDetails?.latitude, propertyDetails?.longitude],
    [propertyDetails?.lat, propertyDetails?.lng],
  ])

  const packageDetails = toObjectValue<{ name?: string; expectedDeliveredCount?: number; bracketMode?: number; servicesIncluded?: string[] }>(item.package) ?? toObjectValue<{ name?: string; expectedDeliveredCount?: number; bracketMode?: number; servicesIncluded?: string[] }>(item.package_details) ?? {}
  const client = toObjectValue<{ id?: number | string; name?: string; email?: string; company_name?: string; phonenumber?: string; totalShoots?: number; total_shoots?: number }>(item.client)
  const photographer = toObjectValue<{ id?: number | string; name?: string; avatar?: string }>(item.photographer)
  const editor = toObjectValue<{ id?: number | string; name?: string; avatar?: string }>(item.editor)
  const ghostUsers = toArrayValue<Record<string, unknown>>(item.ghost_users ?? item.ghostUsers)
    .map((ghostUser) => ({
      id: toOptionalIdString(ghostUser.id) ?? '',
      name: toOptionalString(ghostUser.name) ?? 'Client',
      email: toOptionalString(ghostUser.email),
      company: toOptionalString(ghostUser.company) ?? toOptionalString(ghostUser.company_name),
    }))
    .filter((ghostUser) => Boolean(ghostUser.id))
  const ghostUserIds = (() => {
    const rawIds = toArrayValue<unknown>(item.ghost_user_ids ?? item.ghostUserIds)
      .map((value) => toOptionalIdString(value))
      .filter((value): value is string => Boolean(value))

    if (rawIds.length > 0) return rawIds
    return ghostUsers.map((ghostUser) => ghostUser.id)
  })()
  const editorAssignments = normalizeEditorAssignments(item.editor_assignments ?? item.editorAssignments)
  const serviceObjects = servicesArray
    .filter((service): service is Record<string, unknown> => (
      Boolean(service)
      && typeof service === 'object'
      && !isInvoiceAdjustmentServiceItem(service)
    ))
    .map((service): ShootServiceObject => {
      const category = toObjectValue<{ id?: string | number; name?: string }>(service.category)
      const categoryName =
        category?.name ??
        toOptionalString(service.category_name) ??
        toOptionalString(service.categoryKey) ??
        'Other'

      return {
        id: toOptionalIdString(service.id) ?? Math.random().toString(36).slice(2),
        shoot_service_id: toOptionalIdString(service.shoot_service_id ?? service.shootServiceId) ?? null,
        shootServiceId: toOptionalIdString(service.shootServiceId ?? service.shoot_service_id) ?? null,
        name:
          toOptionalString(service.name) ??
          toOptionalString(service.label) ??
          toOptionalString(service.service_name) ??
          'Unnamed service',
        price: toNumberValue(service.price),
        quantity: toNumberValue(service.quantity, 1),
        pricing_type:
          (toOptionalString(service.pricing_type) as ShootServiceObject['pricing_type']) ??
          undefined,
        photo_count:
          service.photo_count === null || service.photo_count === undefined
            ? undefined
            : toNumberValue(service.photo_count),
        sqft_ranges: toArrayValue<Record<string, unknown>>(service.sqft_ranges).map((range) => ({
          id: typeof range.id === 'number' ? range.id : undefined,
          sqft_from: toNumberValue(range.sqft_from),
          sqft_to: toNumberValue(range.sqft_to),
          duration:
            range.duration === null || range.duration === undefined
              ? null
              : toNumberValue(range.duration),
          price: toNumberValue(range.price),
          photographer_pay:
            range.photographer_pay === null || range.photographer_pay === undefined
              ? null
              : toNumberValue(range.photographer_pay),
          photo_count:
            range.photo_count === null || range.photo_count === undefined
              ? null
              : toNumberValue(range.photo_count),
        })),
        category: category
          ? {
              id: toOptionalIdString(category.id) ?? '',
              name: category.name ?? categoryName,
            }
          : null,
        photographer_pay:
          service.photographer_pay === null || service.photographer_pay === undefined
            ? null
            : toNumberValue(service.photographer_pay),
        photographer_id: toOptionalIdString(service.photographer_id) ?? null,
        resolved_photographer_id: toOptionalIdString(service.resolved_photographer_id) ?? null,
        photographer: normalizeServicePerson(service.photographer),
        editor_id: toOptionalIdString(service.editor_id) ?? null,
        resolved_editor_id: toOptionalIdString(service.resolved_editor_id) ?? null,
        video_editor_id: toOptionalIdString(service.video_editor_id ?? service.videoEditorId) ?? null,
        videoEditorId: toOptionalIdString(service.video_editor_id ?? service.videoEditorId) ?? null,
        video_editing_completed_at: toOptionalIsoString(service.video_editing_completed_at ?? service.videoEditingCompletedAt) ?? null,
        videoEditingCompletedAt: toOptionalIsoString(service.video_editing_completed_at ?? service.videoEditingCompletedAt) ?? null,
        editor: normalizeServicePerson(service.editor),
        editing_completed_at: toOptionalIsoString(service.editing_completed_at) ?? null,
        scheduled_at: toOptionalIsoString(service.scheduled_at ?? service.scheduledAt) ?? null,
        scheduledAt: toOptionalIsoString(service.scheduledAt ?? service.scheduled_at) ?? null,
        workflow_status: toOptionalString(service.workflow_status ?? service.workflowStatus) ?? null,
        workflowStatus: toOptionalString(service.workflowStatus ?? service.workflow_status) ?? null,
        progress_status: toOptionalString(service.progress_status ?? service.progressStatus) ?? null,
        progressStatus: toOptionalString(service.progressStatus ?? service.progress_status) ?? null,
        delivery_status: toOptionalString(service.delivery_status ?? service.deliveryStatus) ?? null,
        deliveryStatus: toOptionalString(service.deliveryStatus ?? service.delivery_status) ?? null,
        ready_at: toOptionalIsoString(service.ready_at ?? service.readyAt) ?? null,
        readyAt: toOptionalIsoString(service.readyAt ?? service.ready_at) ?? null,
        delivered_at: toOptionalIsoString(service.delivered_at ?? service.deliveredAt) ?? null,
        deliveredAt: toOptionalIsoString(service.deliveredAt ?? service.delivered_at) ?? null,
        is_deliverable: toBooleanValue(service.is_deliverable ?? service.isDeliverable, true),
        isDeliverable: toBooleanValue(service.isDeliverable ?? service.is_deliverable, true),
        subtotal:
          service.subtotal === null || service.subtotal === undefined
            ? undefined
            : toNumberValue(service.subtotal),
        paid_amount: toNumberValue(service.paid_amount ?? service.paidAmount, 0),
        paidAmount: toNumberValue(service.paidAmount ?? service.paid_amount, 0),
        balance_due:
          service.balance_due === null || service.balance_due === undefined
            ? undefined
            : toNumberValue(service.balance_due),
        balanceDue:
          service.balanceDue === null || service.balanceDue === undefined
            ? undefined
            : toNumberValue(service.balanceDue),
        payment_status: toOptionalString(service.payment_status ?? service.paymentStatus),
        paymentStatus: toOptionalString(service.paymentStatus ?? service.payment_status),
        force_unlock_delivery: toBooleanValue(service.force_unlock_delivery ?? service.forceUnlockDelivery),
        forceUnlockDelivery: toBooleanValue(service.forceUnlockDelivery ?? service.force_unlock_delivery),
        is_unlocked_for_delivery: toBooleanValue(service.is_unlocked_for_delivery ?? service.isUnlockedForDelivery),
        isUnlockedForDelivery: toBooleanValue(service.isUnlockedForDelivery ?? service.is_unlocked_for_delivery),
        unlock_state: toOptionalString(service.unlock_state ?? service.unlockState),
        unlockState: toOptionalString(service.unlockState ?? service.unlock_state),
        lane: toOptionalString(service.lane) ?? null,
        category_key: toOptionalString(service.category_key) ?? toOptionalString(service.lane) ?? null,
      }
    })
  const serviceItems = rawServiceItems
    .map((serviceItem): ShootServiceObject => {
      const isInvoiceAdjustment = isInvoiceAdjustmentServiceItem(serviceItem)
      const shootServiceId = isInvoiceAdjustment
        ? null
        : toOptionalIdString(serviceItem.shoot_service_id ?? serviceItem.shootServiceId ?? serviceItem.id) ?? null
      const serviceId = isInvoiceAdjustment
        ? undefined
        : toOptionalIdString(serviceItem.service_id ?? serviceItem.serviceId)
      const matchingService = serviceObjects.find((serviceObject) => serviceId && serviceObject.id === serviceId)
      const quantity = toNumberValue(serviceItem.quantity ?? matchingService?.quantity, 1)
      const price = toNumberValue(
        serviceItem.price ?? serviceItem.unit_amount ?? serviceItem.unitAmount ?? matchingService?.price,
        0,
      )
      const invoiceId = toOptionalIdString(serviceItem.invoice_id ?? serviceItem.invoiceId) ?? null
      const invoiceItemId = toOptionalIdString(serviceItem.invoice_item_id ?? serviceItem.invoiceItemId) ?? null
      const stableId = isInvoiceAdjustment
        ? toOptionalIdString(serviceItem.id) ?? (invoiceItemId ? `invoice-adjustment-${invoiceItemId}` : null)
        : serviceId ?? matchingService?.id ?? shootServiceId
      const unitAmount = toNumberValue(serviceItem.unit_amount ?? serviceItem.unitAmount ?? price)
      const totalAmount = toNumberValue(
        serviceItem.total_amount ?? serviceItem.totalAmount ?? serviceItem.subtotal,
        unitAmount * quantity,
      )
      const chargeType = toOptionalString(serviceItem.charge_type ?? serviceItem.chargeType)

      return {
        ...(matchingService ?? {
          id: stableId ?? Math.random().toString(36).slice(2),
          name:
            toOptionalString(serviceItem.name) ??
            toOptionalString(serviceItem.serviceName) ??
            toOptionalString(serviceItem.service_name) ??
            'Service',
          price,
          quantity,
        }),
        id: stableId ?? Math.random().toString(36).slice(2),
        invoice_id: invoiceId,
        invoiceId,
        invoice_item_id: invoiceItemId,
        invoiceItemId,
        source: isInvoiceAdjustment
          ? 'invoice_adjustment'
          : toOptionalString(serviceItem.source),
        is_invoice_adjustment: isInvoiceAdjustment,
        isInvoiceAdjustment,
        service_id: serviceId ?? null,
        serviceId: serviceId ?? null,
        shoot_service_id: shootServiceId,
        shootServiceId: shootServiceId,
        name:
          toOptionalString(serviceItem.name) ??
          toOptionalString(serviceItem.serviceName) ??
          toOptionalString(serviceItem.service_name) ??
          matchingService?.name ??
          'Service',
        price,
        unit_amount: unitAmount,
        unitAmount,
        quantity,
        subtotal:
          serviceItem.subtotal === null || serviceItem.subtotal === undefined
            ? matchingService?.subtotal
            : toNumberValue(serviceItem.subtotal),
        total_amount: totalAmount,
        totalAmount,
        bills_client: isInvoiceAdjustment
          ? toBooleanValue(serviceItem.bills_client ?? serviceItem.billsClient, true)
          : undefined,
        billsClient: isInvoiceAdjustment
          ? toBooleanValue(serviceItem.billsClient ?? serviceItem.bills_client, true)
          : undefined,
        charge_type: chargeType,
        chargeType,
        photographer_id: toOptionalIdString(serviceItem.photographer_id ?? serviceItem.photographerId) ?? matchingService?.photographer_id ?? null,
        photographer: normalizeServicePerson(serviceItem.photographer) ?? matchingService?.photographer ?? null,
        editor_id: toOptionalIdString(serviceItem.editor_id ?? serviceItem.editorId) ?? matchingService?.editor_id ?? null,
        resolved_editor_id: toOptionalIdString(serviceItem.resolved_editor_id ?? serviceItem.resolvedEditorId) ?? matchingService?.resolved_editor_id ?? matchingService?.editor_id ?? null,
        video_editor_id: toOptionalIdString(serviceItem.video_editor_id ?? serviceItem.videoEditorId) ?? matchingService?.video_editor_id ?? null,
        videoEditorId: toOptionalIdString(serviceItem.video_editor_id ?? serviceItem.videoEditorId) ?? matchingService?.videoEditorId ?? matchingService?.video_editor_id ?? null,
        video_editing_completed_at: toOptionalIsoString(serviceItem.video_editing_completed_at ?? serviceItem.videoEditingCompletedAt) ?? matchingService?.video_editing_completed_at ?? null,
        videoEditingCompletedAt: toOptionalIsoString(serviceItem.video_editing_completed_at ?? serviceItem.videoEditingCompletedAt) ?? matchingService?.videoEditingCompletedAt ?? matchingService?.video_editing_completed_at ?? null,
        editor: normalizeServicePerson(serviceItem.editor) ?? matchingService?.editor ?? null,
        scheduled_at: toOptionalIsoString(serviceItem.scheduled_at ?? serviceItem.scheduledAt) ?? matchingService?.scheduled_at ?? null,
        scheduledAt: toOptionalIsoString(serviceItem.scheduledAt ?? serviceItem.scheduled_at) ?? matchingService?.scheduledAt ?? null,
        workflow_status: toOptionalString(serviceItem.workflow_status ?? serviceItem.workflowStatus) ?? matchingService?.workflow_status ?? null,
        workflowStatus: toOptionalString(serviceItem.workflowStatus ?? serviceItem.workflow_status) ?? matchingService?.workflowStatus ?? null,
        progress_status: toOptionalString(serviceItem.progress_status ?? serviceItem.progressStatus) ?? matchingService?.progress_status ?? null,
        progressStatus: toOptionalString(serviceItem.progressStatus ?? serviceItem.progress_status) ?? matchingService?.progressStatus ?? null,
        delivery_status: toOptionalString(serviceItem.delivery_status ?? serviceItem.deliveryStatus) ?? matchingService?.delivery_status ?? null,
        deliveryStatus: toOptionalString(serviceItem.deliveryStatus ?? serviceItem.delivery_status) ?? matchingService?.deliveryStatus ?? null,
        ready_at: toOptionalIsoString(serviceItem.ready_at ?? serviceItem.readyAt) ?? matchingService?.ready_at ?? null,
        readyAt: toOptionalIsoString(serviceItem.readyAt ?? serviceItem.ready_at) ?? matchingService?.readyAt ?? null,
        delivered_at: toOptionalIsoString(serviceItem.delivered_at ?? serviceItem.deliveredAt) ?? matchingService?.delivered_at ?? null,
        deliveredAt: toOptionalIsoString(serviceItem.deliveredAt ?? serviceItem.delivered_at) ?? matchingService?.deliveredAt ?? null,
        is_deliverable: toBooleanValue(serviceItem.is_deliverable ?? serviceItem.isDeliverable, matchingService?.is_deliverable ?? true),
        isDeliverable: toBooleanValue(serviceItem.isDeliverable ?? serviceItem.is_deliverable, matchingService?.isDeliverable ?? true),
        paid_amount: toNumberValue(serviceItem.paid_amount ?? serviceItem.paidAmount, matchingService?.paid_amount ?? 0),
        paidAmount: toNumberValue(serviceItem.paidAmount ?? serviceItem.paid_amount, matchingService?.paidAmount ?? 0),
        balance_due:
          serviceItem.balance_due === null || serviceItem.balance_due === undefined
            ? matchingService?.balance_due
            : toNumberValue(serviceItem.balance_due),
        balanceDue:
          serviceItem.balanceDue === null || serviceItem.balanceDue === undefined
            ? matchingService?.balanceDue
            : toNumberValue(serviceItem.balanceDue),
        payment_status: toOptionalString(serviceItem.payment_status ?? serviceItem.paymentStatus) ?? matchingService?.payment_status,
        paymentStatus: toOptionalString(serviceItem.paymentStatus ?? serviceItem.payment_status) ?? matchingService?.paymentStatus,
        force_unlock_delivery: toBooleanValue(serviceItem.force_unlock_delivery ?? serviceItem.forceUnlockDelivery, matchingService?.force_unlock_delivery ?? false),
        forceUnlockDelivery: toBooleanValue(serviceItem.forceUnlockDelivery ?? serviceItem.force_unlock_delivery, matchingService?.forceUnlockDelivery ?? false),
        is_unlocked_for_delivery: toBooleanValue(serviceItem.is_unlocked_for_delivery ?? serviceItem.isUnlockedForDelivery, matchingService?.is_unlocked_for_delivery ?? false),
        isUnlockedForDelivery: toBooleanValue(serviceItem.isUnlockedForDelivery ?? serviceItem.is_unlocked_for_delivery, matchingService?.isUnlockedForDelivery ?? false),
        unlock_state: toOptionalString(serviceItem.unlock_state ?? serviceItem.unlockState) ?? matchingService?.unlock_state,
        unlockState: toOptionalString(serviceItem.unlockState ?? serviceItem.unlock_state) ?? matchingService?.unlockState,
      }
    })
  const resolvedServiceItems = serviceItems.length
    ? serviceItems
    : serviceObjects.filter((service) => service.shoot_service_id || service.shootServiceId)
  const paymentDetails = toObjectValue<{
    taxRate?: number
    totalPaid?: number
    lastPaymentDate?: string
    lastPaymentType?: string
    invoice_adjustments_total?: number
    invoiceAdjustmentsTotal?: number
    order_total?: number
    orderTotal?: number
  }>(item.payment)
  const paymentSummary = normalizeShootPaymentSummary({
    payments: item.payments,
    base_quote: item.base_quote,
    tax_rate: item.tax_rate,
    tax_amount: item.tax_amount,
    total_quote: item.total_quote,
    total_paid: item.total_paid,
    payment: paymentDetails,
    payment_type: item.payment_type,
  })
  const explicitInvoiceAdjustmentsTotal = toOptionalNumberValue(
    item.invoice_adjustments_total
      ?? item.invoiceAdjustmentsTotal
      ?? paymentDetails?.invoice_adjustments_total
      ?? paymentDetails?.invoiceAdjustmentsTotal,
  )
  const invoiceAdjustmentsTotal = getShootInvoiceAdjustmentTotal({
    serviceItems: resolvedServiceItems,
    invoiceAdjustmentsTotal: explicitInvoiceAdjustmentsTotal,
  })
  const orderTotal = toNumberValue(
    item.order_total
      ?? item.orderTotal
      ?? paymentDetails?.order_total
      ?? paymentDetails?.orderTotal,
    paymentSummary.totalQuote,
  )
  const dropboxPaths = toObjectValue<Record<string, unknown>>(item.dropbox_paths) ?? toObjectValue<Record<string, unknown>>(item.dropboxPaths)
  const primaryAction = toObjectValue<Record<string, unknown> & ShootAction>(item.primary_action)
  const notesValue = item.notes
  const noteObject = toObjectValue<Record<string, unknown>>(notesValue)
  const fallbackApprovalNotes = (() => {
    const directApproval =
      toOptionalString((item as { approval_notes?: unknown }).approval_notes) ??
      toOptionalString((item as { approvalNotes?: unknown }).approvalNotes) ??
      toOptionalString(noteObject?.['approvalNotes']) ??
      toOptionalString(noteObject?.['approval_notes'])

    if (directApproval) return directApproval
    if (typeof notesValue !== 'string') return undefined

    const hasDedicatedNotes = [
      item.shoot_notes,
      item.photographer_notes,
      item.company_notes,
      (item as { editor_notes?: unknown }).editor_notes,
    ].some((value) => Boolean(toOptionalString(value)))

    return hasDedicatedNotes ? toOptionalString(notesValue) : undefined
  })()
  const normalizedNotes = {
    shootNotes: toOptionalString(item.shoot_notes) ?? toOptionalString(notesValue) ?? toOptionalString(noteObject?.['shootNotes']),
    approvalNotes: fallbackApprovalNotes,
    photographerNotes: toOptionalString(item.photographer_notes) ?? toOptionalString(noteObject?.['photographerNotes']),
    companyNotes: toOptionalString(item.company_notes) ?? toOptionalString(noteObject?.['companyNotes']),
    editingNotes: toOptionalString((item as { editor_notes?: unknown }).editor_notes) ?? toOptionalString(noteObject?.['editingNotes']),
  }
  const hasNotes = Object.values(normalizedNotes).some(Boolean)
  const resolvedNotes = hasNotes ? normalizedNotes : notesValue
  const shootId = item.id ?? item.shoot_id ?? Math.random().toString(36).slice(2)
  const resolvedEditor =
    (editor
      ? { id: editor.id ? String(editor.id) : undefined, name: editor.name ?? 'Unassigned', avatar: editor.avatar }
      : undefined) ??
    (editorAssignments[0]?.editor
      ? {
          id: editorAssignments[0].editor?.id ? String(editorAssignments[0].editor?.id) : undefined,
          name: editorAssignments[0].editor?.name ?? 'Unassigned',
          avatar: editorAssignments[0].editor?.avatar,
          email: editorAssignments[0].editor?.email,
        }
      : undefined)

  return {
    id: String(shootId),
    ...shootAutoDeliveryFields(item),
    mediaOrderVersion: toOptionalNumberValue(item.media_order_version ?? item.mediaOrderVersion),
    ...normalizeActiveShootWork(item),
    scheduledDate: toStringValue(item.scheduled_date ?? item.scheduledDate),
    timezone: toOptionalString(item.timezone) ?? null,
    time: toStringValue(item.time, 'TBD'),
    propertySlug: toStringValue(item.property_slug ?? item.propertySlug),
    canViewVideoEditorContext: (item.can_view_video_editor_context ?? item.canViewVideoEditorContext) === true,
    dropboxPaths,
    client: {
      name: client?.name ?? 'Unknown Client',
      email: client?.email ?? '',
      company: client?.company_name ?? '',
      phone: client?.phonenumber ?? '',
      totalShoots: toNumberValue(client?.totalShoots ?? client?.total_shoots, 0),
      id: client?.id ? String(client.id) : undefined,
    },
    location: {
      address,
      city,
      state,
      zip,
      fullAddress,
      latitude: coordinates?.lat,
      longitude: coordinates?.lng,
    },
    photographer: photographer ? { id: photographer.id ? String(photographer.id) : undefined, name: photographer.name ?? 'Unassigned', avatar: photographer.avatar } : undefined,
    editor: resolvedEditor,
    editorId: resolvedEditor?.id ? String(resolvedEditor.id) : undefined,
    services: serviceValues,
    serviceObjects: serviceObjects.length ? serviceObjects : undefined,
    serviceItems: resolvedServiceItems.length ? resolvedServiceItems : undefined,
    service_items: resolvedServiceItems.length ? resolvedServiceItems : undefined,
    editorAssignments: editorAssignments.length ? editorAssignments : undefined,
    paymentStatus: paymentSummary.paymentStatus,
    payment_status: paymentSummary.paymentStatus,
    bypassPaywall: toBooleanValue(item.bypass_paywall ?? item.bypassPaywall),
    bypass_paywall: toBooleanValue(item.bypass_paywall ?? item.bypassPaywall),
    require_full_payment_before_downloads: toBooleanValue(item.require_full_payment_before_downloads ?? item.requireFullPaymentBeforeDownloads),
    full_payment_downloads_locked: typeof (item.full_payment_downloads_locked ?? item.fullPaymentDownloadsLocked) === 'boolean'
      ? toBooleanValue(item.full_payment_downloads_locked ?? item.fullPaymentDownloadsLocked) : undefined,
    has_released_delivery_attachments: toBooleanValue(item.has_released_delivery_attachments),
    status: (() => {
      const status = toStringValue(item.status)
      return status === 'hold_on' ? 'on_hold' : status
    })(),
    workflowStatus: (() => {
      const wfStatus = toStringValue(item.workflow_status ?? item.workflowStatus)
      return wfStatus === 'hold_on' ? 'on_hold' : wfStatus
    })(),
    deliveryStatus: toStringValue(item.delivery_status ?? item.deliveryStatus),
    payment: {
      baseQuote: paymentSummary.baseQuote,
      taxRate: paymentSummary.taxRate,
      taxAmount: paymentSummary.taxAmount,
      invoiceAdjustmentsTotal,
      orderTotal,
      totalQuote: paymentSummary.totalQuote,
      totalPaid: paymentSummary.totalPaid,
      paymentStatus: paymentSummary.paymentStatus,
      lastPaymentDate: paymentSummary.lastPaymentDate,
      lastPaymentType: paymentSummary.lastPaymentType,
    },
    isPrivateListing: toBooleanValue(item.is_private_listing ?? item.isPrivateListing),
    notes: resolvedNotes,
    standingEditorNotes: parseShootStandingEditorNotes(item.standing_editor_notes ?? item.standingEditorNotes),
    adminIssueNotes: item.admin_issue_notes as string | undefined,
    isFlagged: toBooleanValue(item.is_flagged),
    issuesResolvedAt: item.issues_resolved_at as string | undefined,
    issuesResolvedBy: item.issues_resolved_by as string | undefined,
    submittedForReviewAt: item.submitted_for_review_at as string | undefined,
    createdBy: toStringValue(item.created_by, 'System'),
    completedDate: item.completed_date?.toString() ?? (item.completedDate as string | undefined),
    package: {
      name: packageDetails.name ?? toStringValue(item.package_name) ?? serviceValues?.[0],
      expectedDeliveredCount: packageDetails.expectedDeliveredCount ?? (item.expected_final_count as number | undefined),
      bracketMode: normalizeBracketMode(packageDetails.bracketMode ?? item.bracket_mode),
      servicesIncluded: packageDetails.servicesIncluded ?? serviceValues,
    },
    expectedRawCount: item.expected_raw_count as number | undefined,
    rawPhotoCount: item.raw_photo_count as number | undefined,
    editedPhotoCount: item.edited_photo_count as number | undefined,
    rawMissingCount: item.raw_missing_count as number | undefined,
    editedMissingCount: item.edited_missing_count as number | undefined,
    missingRaw: toBooleanValue(item.missing_raw),
    missingFinal: toBooleanValue(item.missing_final),
    mediaSummary: item.media_summary as ShootData['mediaSummary'],
    heroImage: toOptionalString(item.hero_image ?? item.heroImage),
    previewImages: (() => {
      const urls = [
        ...toArrayValue<unknown>(item.previewImages),
        ...toArrayValue<unknown>(item.preview_images),
      ]
        .filter((image): image is string => typeof image === 'string' && Boolean(image.trim()))
      return urls.length ? Array.from(new Set(urls)) : undefined
    })(),
    preview_images: (() => {
      const urls = [
        ...toArrayValue<unknown>(item.preview_images),
        ...toArrayValue<unknown>(item.previewImages),
      ]
        .filter((image): image is string => typeof image === 'string' && Boolean(image.trim()))
      return urls.length ? Array.from(new Set(urls)) : undefined
    })(),
    weather: item.weather as ShootData['weather'],
    ghostUsers: ghostUsers.length ? ghostUsers : undefined,
    ghostUserIds: ghostUserIds.length ? ghostUserIds : undefined,
    isGhostVisibleForUser: toBooleanValue(item.is_ghost_visible_for_user ?? item.isGhostVisibleForUser),
    holdStatus: resolveHoldStatusValue(item),
    ...normalizeShootActionRequests(item),
    primaryAction: primaryAction ?? undefined,
    files: toArrayValue<ShootFileData>(item.files),
    tourPurchased: toBooleanValue(item.tourPurchased ?? item.tour_purchased),
    can_manage_zillow_visibility: item.can_manage_zillow_visibility === true,
    can_manage_tour_visibility: typeof item.can_manage_tour_visibility === 'boolean'
      ? item.can_manage_tour_visibility
      : undefined,
    tourLinks: (item.tour_links ?? item.tourLinks) as ShootData['tourLinks'],
    // Featured-shoot fields — required so the Shoot History "Featured" tab can
    // identify featured/pending shoots (isFeaturedTabShoot). Without these the
    // featured filter never matches and the tab is always empty even though the
    // backend's tab=featured scope returns the shoots.
    // A summary that omitted the gallery cannot establish that a cover is missing.
    featured_homepage_images: Array.isArray(item.featured_homepage_images ?? item.featuredHomepageImages)
      ? normalizeShootFeaturedHomepage(item).featured_homepage_images : undefined,
    isFeatured: toBooleanValue(item.isFeatured ?? item.is_featured),
    is_featured: toBooleanValue(item.is_featured ?? item.isFeatured),
    featuredPending: toBooleanValue(item.featuredPending ?? item.featured_pending),
    featured_pending: toBooleanValue(item.featured_pending ?? item.featuredPending),
    featuredStatus: toStringValue(item.featuredStatus ?? item.featured_status, 'none'),
    featured_status: toStringValue(item.featured_status ?? item.featuredStatus, 'none'),
    featuredRequestedAt: toStringValue(item.featuredRequestedAt ?? item.featured_requested_at),
    featured_requested_at: toStringValue(item.featured_requested_at ?? item.featuredRequestedAt),
  }
}
