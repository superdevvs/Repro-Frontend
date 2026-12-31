import { useEffect, useMemo, useState } from 'react'
import { useToast } from '@/hooks/use-toast'
import { API_BASE_URL } from '@/config/env'
import { ShootData } from '@/types/shoots'
import type { NormalizedPropertyDetails } from '@/utils/shootTourData'

type SourceMapValue = string | number | null | undefined

type SourceMap = Record<string, unknown>

type ShootWithLegacyMls = ShootData & {
  mls_id?: SourceMapValue
  mlsId?: SourceMapValue
}

const getShootMlsValue = (shoot: ShootData): SourceMapValue => {
  const legacyShoot = shoot as ShootWithLegacyMls
  return legacyShoot.mls_id ?? legacyShoot.mlsId
}

const getShootTourPropertyErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error && error.message) {
    return error.message
  }

  return fallback
}

type UseShootTourPropertyEditorArgs = {
  shoot: ShootData
  unitId?: string | number
  isAdmin: boolean
  isRep?: boolean
  isClient?: boolean
  onShootUpdate: () => void
  sourceTourLinks: SourceMap
  sourcePropertyDetails: SourceMap
  normalizedPropertyDetails: NormalizedPropertyDetails
}

export function useShootTourPropertyEditor({
  shoot,
  unitId,
  isAdmin,
  isRep = false,
  isClient = false,
  onShootUpdate,
  sourceTourLinks,
  sourcePropertyDetails,
  normalizedPropertyDetails,
}: UseShootTourPropertyEditorArgs) {
  const { toast } = useToast()
  const [propertyDescription, setPropertyDescription] = useState('')
  const [isSavingDescription, setIsSavingDescription] = useState(false)
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false)
  const [propertyMls, setPropertyMls] = useState('')
  const [propertyPrice, setPropertyPrice] = useState('')
  const [propertyLotSize, setPropertyLotSize] = useState('')
  const [propertyBedrooms, setPropertyBedrooms] = useState('')
  const [propertyBathrooms, setPropertyBathrooms] = useState('')
  const [propertySqft, setPropertySqft] = useState('')
  const [listingType, setListingType] = useState<string>('')
  const [propertyStatus, setPropertyStatus] = useState<string>('available')
  const [isSavingListingType, setIsSavingListingType] = useState(false)
  const [isSavingPropertyStatus, setIsSavingPropertyStatus] = useState(false)
  const [isSavingPropertyDetails, setIsSavingPropertyDetails] = useState(false)

  const isClientView = Boolean(isClient && !isAdmin)
  const canEditPropertyInfo = Boolean(isAdmin || isClientView)

  const canEditPropertyType = !unitId && !isClientView && (isAdmin || isRep) && shoot.canManageBooking === true
  const savedPropertyType = String(normalizedPropertyDetails.property_type ?? '')
  const [typeDraft, setTypeDraft] = useState<{ value: string; version: ShootData['editVersion'] } | null>(null)
  useEffect(() => {
    setTypeDraft(null)
  }, [shoot.id, unitId, savedPropertyType, canEditPropertyType])
  const propertyType = typeDraft?.value ?? savedPropertyType
  const setPropertyType = (value: string) => {
    if (!canEditPropertyType) return
    setTypeDraft(value === savedPropertyType ? null : { value, version: typeDraft?.version ?? shoot.editVersion })
  }

  const normalizedPropertyValues = useMemo(() => {
    const normalizedMls =
      sourceTourLinks?.property_mls ||
      getShootMlsValue(shoot) ||
      sourcePropertyDetails?.mls_id ||
      sourcePropertyDetails?.mlsId ||
      ''
    const normalizedPrice =
      sourceTourLinks?.property_price ??
      sourcePropertyDetails?.price ??
      sourcePropertyDetails?.listPrice ??
      ''
    const normalizedLotSize =
      sourceTourLinks?.property_lot_size ??
      sourcePropertyDetails?.lot_size ??
      sourcePropertyDetails?.lotSize ??
      ''

    return {
      propertyDescription: String(sourceTourLinks?.property_description || ''),
      propertyMls: normalizedMls ? String(normalizedMls) : '',
      propertyPrice: normalizedPrice !== '' && normalizedPrice !== null && normalizedPrice !== undefined ? String(normalizedPrice) : '',
      propertyLotSize: normalizedLotSize !== '' && normalizedLotSize !== null && normalizedLotSize !== undefined ? String(normalizedLotSize) : '',
      propertyBedrooms:
        normalizedPropertyDetails?.bedrooms !== undefined && normalizedPropertyDetails?.bedrooms !== null
          ? String(normalizedPropertyDetails.bedrooms)
          : '',
      propertyBathrooms:
        normalizedPropertyDetails?.bathrooms !== undefined && normalizedPropertyDetails?.bathrooms !== null
          ? String(normalizedPropertyDetails.bathrooms)
          : '',
      propertySqft:
        normalizedPropertyDetails?.sqft !== undefined && normalizedPropertyDetails?.sqft !== null
          ? String(normalizedPropertyDetails.sqft)
          : '',
      listingType: shoot.listing_type || shoot.listingType || '',
      propertyStatus: shoot.property_status || shoot.propertyStatus || 'available',
    }
  }, [normalizedPropertyDetails, shoot, sourcePropertyDetails, sourceTourLinks])

  useEffect(() => {
    setPropertyDescription(normalizedPropertyValues.propertyDescription)
    setPropertyMls(normalizedPropertyValues.propertyMls)
    setPropertyPrice(normalizedPropertyValues.propertyPrice)
    setPropertyLotSize(normalizedPropertyValues.propertyLotSize)
    setPropertyBedrooms(normalizedPropertyValues.propertyBedrooms)
    setPropertyBathrooms(normalizedPropertyValues.propertyBathrooms)
    setPropertySqft(normalizedPropertyValues.propertySqft)
    setListingType(normalizedPropertyValues.listingType)
    setPropertyStatus(normalizedPropertyValues.propertyStatus)
  }, [normalizedPropertyValues])

  const savePropertyField = async (field: string, value: string): Promise<boolean> => {
    if (!canEditPropertyInfo) return false
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token')
      const res = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}${unitId ? `/units/${unitId}/tour` : ''}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        body: JSON.stringify({
          tour_links: {
            [field]: value || null,
          },
        }),
      })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ message: 'Failed to save' }))
        throw new Error(errorData.message || 'Failed to save')
      }
      await onShootUpdate()
      return true
    } catch (err: unknown) {
      toast({ title: 'Error', description: getShootTourPropertyErrorMessage(err, 'Failed to save property info.'), variant: 'destructive' })
      return false
    }
  }

  const savePropertyDetails = async () => {
    const changes: Record<string, unknown> = {}
    if (canEditPropertyType && typeDraft?.value && propertyType !== savedPropertyType) {
      Object.assign(changes, {
        property_details: { property_type: propertyType },
        expected_edit_version: typeDraft.version,
        notify_client: false,
        notify_photographer: false,
      })
    }

    // Leave unchanged facts out so a type correction uses the metadata-only API path.
    if (canEditPropertyInfo) {
      const fields = [
        ['bedrooms', propertyBedrooms, normalizedPropertyValues.propertyBedrooms, 'bedrooms'],
        ['bathrooms', propertyBathrooms, normalizedPropertyValues.propertyBathrooms, 'bathrooms'],
        ['sqft', propertySqft, normalizedPropertyValues.propertySqft, 'square feet'],
      ] as const
      for (const [field, value, saved, label] of fields) {
        if (value.trim() === saved.trim()) continue
        const parsed = value.trim() === '' ? null : Number(value)
        if (parsed !== null && (!Number.isFinite(parsed) || (field !== 'bathrooms' && !Number.isInteger(parsed)))) {
          toast({ title: 'Invalid value', description: `Please enter a valid ${label} value.`, variant: 'destructive' })
          return
        }
        changes[field] = parsed
      }
    }
    if (!Object.keys(changes).length) return

    try {
      setIsSavingPropertyDetails(true)
      const token = localStorage.getItem('authToken') || localStorage.getItem('token')
      const res = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}${unitId ? `/units/${unitId}/tour` : ''}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        body: JSON.stringify(changes),
      })

      if (!res.ok) {
        if (res.status === 409) throw new Error('This shoot has changed. Reload it before saving your changes.')
        const errorData = await res.json().catch(() => ({ message: 'Failed to save' }))
        throw new Error(errorData.message || 'Failed to save')
      }

      toast({ title: 'Saved', description: 'Property details updated successfully.' })
      await onShootUpdate()
    } catch (err: unknown) {
      toast({ title: 'Error', description: getShootTourPropertyErrorMessage(err, 'Failed to save property info.'), variant: 'destructive' })
    } finally {
      setIsSavingPropertyDetails(false)
    }
  }

  const saveShootField = async (field: string, value: string, setLoading: (value: boolean) => void) => {
    if (!canEditPropertyInfo) return
    setLoading(true)
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token')
      const res = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}${unitId ? `/units/${unitId}/tour` : ''}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        body: JSON.stringify({ [field]: value }),
      })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ message: 'Failed to save' }))
        throw new Error(errorData.message || 'Failed to save')
      }
      toast({ title: 'Saved', description: `${field.replace('_', ' ')} updated.` })
      await onShootUpdate()
    } catch (err: unknown) {
      toast({ title: 'Error', description: getShootTourPropertyErrorMessage(err, 'Failed to save.'), variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  const handleGenerateDescription = async () => {
    if (!canEditPropertyInfo) return
    setIsGeneratingDescription(true)
    try {
      const token = localStorage.getItem('authToken') || localStorage.getItem('token')
      const res = await fetch(`${API_BASE_URL}/api/shoots/${shoot.id}/generate-description${unitId ? `?unitId=${unitId}` : ''}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ message: 'Failed to generate description' }))
        throw new Error(errorData.message || 'Failed to generate description')
      }
      const data = await res.json()
      if (data.description) {
        setPropertyDescription(data.description)
        toast({
          title: 'Generated',
          description: `AI description generated using ${data.images_used || 0} images. Click Save Description to apply it.`,
        })
      }
    } catch (err: unknown) {
      toast({ title: 'Error', description: getShootTourPropertyErrorMessage(err, 'Failed to generate description.'), variant: 'destructive' })
    } finally {
      setIsGeneratingDescription(false)
    }
  }

  const handleSaveDescription = async () => {
    if (!canEditPropertyInfo) return
    setIsSavingDescription(true)
    try {
      const saved = await savePropertyField('property_description', propertyDescription)
      if (saved) {
        toast({ title: 'Saved', description: 'Property description updated successfully.' })
      }
    } finally {
      setIsSavingDescription(false)
    }
  }

  return {
    isClientView,
    canEditPropertyInfo,
    canEditPropertyType,
    propertyType,
    savedPropertyType,
    setPropertyType,
    propertyDescription,
    setPropertyDescription,
    isSavingDescription,
    isGeneratingDescription,
    propertyMls,
    setPropertyMls,
    propertyPrice,
    setPropertyPrice,
    propertyLotSize,
    setPropertyLotSize,
    propertyBedrooms,
    setPropertyBedrooms,
    propertyBathrooms,
    setPropertyBathrooms,
    propertySqft,
    setPropertySqft,
    listingType,
    setListingType,
    propertyStatus,
    setPropertyStatus,
    isSavingListingType,
    setIsSavingListingType,
    isSavingPropertyStatus,
    setIsSavingPropertyStatus,
    isSavingPropertyDetails,
    savePropertyField,
    savePropertyDetails,
    saveShootField,
    handleGenerateDescription,
    handleSaveDescription,
  }
}
