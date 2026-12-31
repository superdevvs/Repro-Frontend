import { DigitalEnhancements } from './DigitalEnhancements';
import { ordinaryMedia, tourEnhancements } from './publicTourData';
import { PublicPhotoDisclosure } from './shared/PublicPhotoDisclosure';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineSpinner } from '@/components/ui/inline-spinner';
import React, { useEffect, useMemo, useRef, useState } from "react";
import { API_BASE_URL } from "@/config/env";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { motion, useScroll, useMotionValueEvent } from "framer-motion";
import { MapPin, BedDouble, Bath, Maximize, ChevronDown, ChevronLeft, ChevronRight, Mail, User, Wind, Sun, Cloud, CloudRain, Snowflake, Droplets, Link2, ExternalLink, Users } from "lucide-react";
import { sanitizeTourEmbedHtml } from './videoControlRestrictions';
import { filterVirtualTourEmbeds, getTourMediaEmbedUrl } from './tourMediaEmbedUrl';
import { PropertyInfoSummary } from './PropertyInfoSummary';
import { formatTourPropertyType } from './tourDisplayUtils';
import { Public3dTourViewer } from './Public3dTourViewer';
import { FloorplanSection } from './FloorplanSection';
import { resolvePublicZillowSources } from './publicZillowTour';
import {
  resolvePublicEmbedSources,
  resolvePublicIguideSources,
  resolvePublicTourVariantFromPath,
} from './publicIguideModel';
import { TourContactNumbers } from './TourContactNumbers';
import { publicGalleryPhotos, normalizePublicPhotoRenditions, readPublicPlan3d, type PublicPlan3d, type PublicTourPhotoRenditions } from './publicTourData';
import { publicTourImageSource } from './shared/publicTourImage';

interface ShootData {
  id: number;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  client_name?: string;
  client_company?: string;
  client_email?: string;
  client_phone?: string;
  office_phone?: string;
  show_office_phone_on_tour?: boolean;
}

interface PropertyDetails {
  beds?: number;
  bedrooms?: number;
  baths?: number;
  bathrooms?: number;
  sqft?: number;
  squareFeet?: number;
  square_feet?: number;
  year_built?: number;
  price?: string;
  lot_size?: string | number;
  lotSize?: string | number;
  mls_id?: string | number;
  mlsId?: string | number;
  description?: string;
  property_type?: string;
  propertyType?: string;
  listing_type?: string;
  listingType?: string;
  property_status?: string;
  propertyStatus?: string;
  building?: Array<{ bedrooms?: number; baths?: number }>;
  areas?: Array<{ areaSquareFeet?: number; type?: string }>;
}

interface WeatherInfo {
  temperature?: number | string;
  description?: string;
  icon?: string;
  windSpeed?: number | string;
  humidity?: number | string;
}

type SectionId = 'header' | 'gallery' | 'details' | 'embeds' | 'video' | 'floorplan' | 'contact';

export function NeoTour({ initialData }: { initialData?: unknown } = {}) {
  const [enhancements, setEnhancements] = useState<ReturnType<typeof tourEnhancements>>([]);
  const [photoRenditions, setPhotoRenditions] = useState<PublicTourPhotoRenditions>({});
  const [photos, setPhotos] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [videoLink, setVideoLink] = useState<string | null>(null);
  const [shoot, setShoot] = useState<ShootData | null>(null);
  const [propertyDetails, setPropertyDetails] = useState<PropertyDetails | null>(null);
  const [floorplans, setFloorplans] = useState<unknown[]>([]);
  const [zillowFloorplanUrl, setZillowFloorplanUrl] = useState('');
  const [plan3d, setPlan3d] = useState<PublicPlan3d>();
  const [matterportUrl, setMatterportUrl] = useState<string | null>(null);
  const [zillowUrl, setZillowUrl] = useState<string | null>(null);
  const [iguideUrl, setIguideUrl] = useState<string | null>(null);
  const [iguideOpenUrl, setIguideOpenUrl] = useState<string | null>(null);
  const [embeds, setEmbeds] = useState<Array<{ id: string; title: string; branded: string; mls: string }>>([]);
  const [featuredEmbedId, setFeaturedEmbedId] = useState<string>('');
  const [tourSettings, setTourSettings] = useState({
    header_position: 'center',
    tour_version: 'standard',
    realtor_info: '',
    autoplay: false,
  });
  const [loading, setLoading] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [activeSection, setActiveSection] = useState<SectionId>('header');
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const publicTourVariant = useMemo(
    () => resolvePublicTourVariantFromPath(window.location.pathname),
    [],
  );

  const headerRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const detailsRef = useRef<HTMLDivElement>(null);
  const embedsRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLDivElement>(null);
  const contactRef = useRef<HTMLDivElement>(null);
  const floorplanRef = useRef<HTMLDivElement>(null);
  
  const { scrollY } = useScroll();
  const [scrollProgress, setScrollProgress] = useState(0);

  // Track scroll position to update active section and overlay cards
  useMotionValueEvent(scrollY, "change", (latest) => {
    setScrollProgress(latest);
    
    const windowHeight = window.innerHeight;
    const sections = [
      { id: 'floorplan' as SectionId, ref: floorplanRef },
      { id: 'embeds' as SectionId, ref: embedsRef },
      { id: 'header' as SectionId, ref: headerRef },
      { id: 'gallery' as SectionId, ref: galleryRef },
      { id: 'details' as SectionId, ref: detailsRef },
      { id: 'video' as SectionId, ref: videoRef },
      { id: 'contact' as SectionId, ref: contactRef },
    ];

    for (let i = sections.length - 1; i >= 0; i--) {
      const section = sections[i];
      if (section.ref.current) {
        const rect = section.ref.current.getBoundingClientRect();
        if (rect.top <= windowHeight * 0.3) {
          setActiveSection(section.id);
          break;
        }
      }
    }
  });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const shootId = params.get('shootId');
        if (!shootId && initialData === undefined) { setLoading(false); return; }
        
        // Determine which endpoint to use based on current route
        const endpoint = publicTourVariant === 'generic-mls' ? 'g-mls' : publicTourVariant;
        
        // The parent has already fetched and authorized this exact tour/unit.
        const data = initialData ?? await (await fetch(`${API_BASE_URL}/api/public/shoots/${shootId}/${endpoint}`, { cache: 'no-cache' })).json();
        const gallery = publicGalleryPhotos(data);
        const groups = tourEnhancements(data, publicTourVariant === 'branded');
        setEnhancements(groups);
        setPhotos(gallery);
        setPhotoRenditions(normalizePublicPhotoRenditions(data, gallery));
        setVideos(Array.isArray(data?.videos) ? ordinaryMedia(data.videos, groups) : []);
        if (data?.video_link || data?.tour_links?.video_link) setVideoLink(data.video_link || data.tour_links?.video_link);
        if (data?.shoot) setShoot(data.shoot);
        if (data?.property_details) setPropertyDetails(data.property_details);
        if (data?.matterport_url) setMatterportUrl(data.matterport_url);
        const zillow = resolvePublicZillowSources(data, publicTourVariant);
        setZillowUrl(zillow.tourUrl || null);
        setZillowFloorplanUrl(zillow.floorplanUrl);
        setPlan3d(readPublicPlan3d(data, publicTourVariant));
        const iguideSources = resolvePublicIguideSources(data, publicTourVariant);
        setIguideUrl(iguideSources.inlineUrl || null);
        setIguideOpenUrl(iguideSources.openUrl || null);
        if (data?.floorplans || data?.iguide_floorplans) {
          const fps = data.floorplans || data.iguide_floorplans || [];
          setFloorplans(Array.isArray(fps) ? fps : []);
        }

        const rawEmbeds = Array.isArray(data?.tour_links?.embeds) ? data.tour_links.embeds : [];
        const normalizedEmbeds = rawEmbeds.map((embed: Record<string, unknown> & { id?: string; title?: string }, index: number) => ({
          id: embed?.id || `embed-${shootId}-${index}`,
          title: embed?.title || `Embed ${index + 1}`,
          ...resolvePublicEmbedSources(embed, publicTourVariant),
        })).filter((embed) => publicTourVariant === 'branded'
          ? Boolean(embed.branded || embed.mls)
          : Boolean(embed.mls));
        setEmbeds(normalizedEmbeds);
        setFeaturedEmbedId(data?.tour_links?.featured_embed_id || data?.tour_links?.featured_embed || '');
        setTourSettings({
          header_position: data?.tour_links?.header_position || 'center',
          tour_version: data?.tour_links?.tour_version || 'standard',
          realtor_info: data?.tour_links?.realtor_info || '',
          autoplay: Boolean(data?.tour_links?.autoplay),
        });
        
        // Fetch weather if available
        if (data?.weather) {
          setWeather(data.weather);
        }
      } catch (err) {
        console.error('Error fetching tour data:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [publicTourVariant, initialData]);

  const propertyType = formatTourPropertyType(propertyDetails);
  const getBeds = () => propertyDetails?.beds || propertyDetails?.bedrooms || propertyDetails?.building?.[0]?.bedrooms || null;
  const getBaths = () => propertyDetails?.baths || propertyDetails?.bathrooms || propertyDetails?.building?.[0]?.baths || null;
  const getSqft = () => {
    if (propertyDetails?.sqft) return propertyDetails.sqft;
    if (propertyDetails?.squareFeet) return propertyDetails.squareFeet;
    if (propertyDetails?.square_feet) return propertyDetails.square_feet;
    const area = propertyDetails?.areas?.find(a => a.type?.includes('Finished') || a.type?.includes('Building'));
    return area?.areaSquareFeet || null;
  };

  const scrollToSection = (id: SectionId) => {
    setActiveSection(id);
    const refs: Record<SectionId, React.RefObject<HTMLDivElement>> = {
      header: headerRef,
      gallery: galleryRef,
      details: detailsRef,
      embeds: embedsRef,
      video: videoRef,
      contact: contactRef,
      floorplan: floorplanRef,
    };
    refs[id].current?.scrollIntoView({ behavior: "smooth" });
  };

  const openLightbox = (index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  const navigateLightbox = (direction: "prev" | "next") => {
    if (direction === "prev") {
      setLightboxIndex((prev) => (prev === 0 ? photos.length - 1 : prev - 1));
    } else {
      setLightboxIndex((prev) => (prev === photos.length - 1 ? 0 : prev + 1));
    }
  };

  const beds = getBeds();
  const baths = getBaths();
  const sqft = getSqft();
  const orderedEmbeds = useMemo(() => {
    return filterVirtualTourEmbeds(embeds, {
      videoUrls: [videoLink],
      featuredId: featuredEmbedId,
      getValue: (embed) =>
        publicTourVariant === 'branded' ? embed.branded || embed.mls || '' : embed.mls || '',
    });
  }, [embeds, featuredEmbedId, videoLink, publicTourVariant]);
  const heroAlignment = tourSettings.header_position === 'left'
    ? 'items-start text-left'
    : tourSettings.header_position === 'right'
      ? 'items-end text-right'
      : 'items-center text-center';
  const heroContentAlign = tourSettings.header_position === 'left'
    ? 'items-start'
    : tourSettings.header_position === 'right'
      ? 'items-end'
      : 'items-center';
  const showVersionBadge = tourSettings.tour_version && tourSettings.tour_version !== 'standard';

  // Convert YouTube/Vimeo share URLs to iframe-safe player embeds
  const getEmbedUrl = getTourMediaEmbedUrl;

  const appendAutoplayParam = (url: string) => {
    if (!tourSettings.autoplay || !url) return url;
    if (url.includes('autoplay=')) return url;
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}autoplay=1&mute=1`;
  };

  const applyAutoplayToEmbedHtml = (html: string) => {
    return sanitizeTourEmbedHtml(html, appendAutoplayParam);
  };

  const isEmbedHtml = (value: string) => value.includes('<') && value.includes('>');
  const getEmbedValue = (embed: { branded: string; mls: string }) =>
    publicTourVariant === 'branded' ? embed.branded || embed.mls || '' : embed.mls || '';

  const renderWeatherIcon = (icon?: string) => {
    switch (icon) {
      case 'sunny':
        return <Sun className="w-4 h-4" />;
      case 'rainy':
        return <CloudRain className="w-4 h-4" />;
      case 'snowy':
        return <Snowflake className="w-4 h-4" />;
      default:
        return <Cloud className="w-4 h-4" />;
    }
  };

  // Get overlay card content based on active section
  const getOverlayContent = () => {
    switch (activeSection) {
      case 'header':
        return weather ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-blue-400">
              {renderWeatherIcon(weather.icon)}
              <span className="text-sm font-medium">
                {weather.temperature ? `${weather.temperature}°` : 'N/A'}
              </span>
            </div>
            {weather.windSpeed && (
              <div className="flex items-center gap-2 text-blue-300 text-xs">
                <Wind className="w-3 h-3" />
                <span>{weather.windSpeed} km/h</span>
              </div>
            )}
            {weather.humidity && (
              <div className="flex items-center gap-2 text-blue-300 text-xs">
                <Droplets className="w-3 h-3" />
                <span>{weather.humidity}%</span>
              </div>
            )}
          </div>
        ) : null;
      case 'gallery':
        return (
          <div className="space-y-1">
            <div className="text-xs text-blue-300 uppercase tracking-wider">Gallery</div>
            <div className="text-sm font-medium text-blue-400">{photos.length} Photos</div>
          </div>
        );
      case 'details':
        return (
          <div className="space-y-1">
            <div className="text-xs text-blue-300 uppercase tracking-wider">Property Details</div>
            <div className="flex items-center gap-3 text-sm text-blue-400">
              {beds && <span>{beds} Beds</span>}
              {baths && <span>{baths} Baths</span>}
              {sqft && <span>{sqft.toLocaleString()} Sq Ft</span>}
            </div>
          </div>
        );
      case 'video':
        return (
          <div className="space-y-1">
            <div className="text-xs text-blue-300 uppercase tracking-wider">Video Tour</div>
            <div className="text-sm font-medium text-blue-400">Available</div>
          </div>
        );
      case 'embeds':
        return (
          <div className="space-y-1">
            <div className="text-xs text-blue-300 uppercase tracking-wider">Embeds</div>
            <div className="text-sm font-medium text-blue-400">{orderedEmbeds.length} items</div>
          </div>
        );
      case 'contact':
        return (
          <div className="space-y-1">
            <div className="text-xs text-blue-300 uppercase tracking-wider">Contact</div>
            <div className="text-sm font-medium text-blue-400">{shoot?.client_name || 'Agent'}</div>
          </div>
        );
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-950">
        <div className="text-center">
          <InlineSpinner className="w-12 h-12 mx-auto mb-4" />
          <p className="text-slate-400">Loading property tour...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-auto bg-slate-950 text-slate-100 font-sans">
      {/* Floating Navigation */}
      <motion.nav 
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        className="fixed top-0 left-0 right-0 z-50 bg-slate-950/80 backdrop-blur-xl border-b border-blue-500/20"
      >
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-center">
          <div className="hidden md:flex items-center gap-1 bg-slate-900/50 rounded-full p-1 border border-blue-500/30">
            {[
              { id: 'header' as SectionId, label: 'Header' },
              { id: 'gallery' as SectionId, label: 'Gallery' },
              { id: 'details' as SectionId, label: 'Details' },
              ...(orderedEmbeds.length > 0 ? [{ id: 'embeds' as SectionId, label: 'Embeds' }] : []),
              ...(videoLink ? [{ id: 'video' as SectionId, label: 'Video' }] : []),
              ...(floorplans.length || zillowFloorplanUrl || plan3d ? [{ id: 'floorplan' as SectionId, label: 'Floor Plans' }] : []),
              { id: 'contact' as SectionId, label: 'Contact' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => scrollToSection(item.id)}
                className={cn(
                  "px-4 py-2 rounded-full text-sm font-medium transition-all duration-300",
                  activeSection === item.id
                    ? "bg-blue-500 text-white shadow-lg shadow-blue-500/50"
                    : "text-slate-400 hover:text-blue-400 hover:bg-slate-800/50"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </motion.nav>

      {/* Adaptive Overlay Card */}
      {getOverlayContent() && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          key={activeSection}
          className="fixed top-24 right-6 z-40 bg-slate-900/90 backdrop-blur-xl border border-blue-500/30 rounded-lg p-4 shadow-xl shadow-blue-500/10"
        >
          {getOverlayContent()}
        </motion.div>
      )}

      {/* 3D Tour Section - Show first if available */}
      {(matterportUrl || iguideUrl || zillowUrl) && (
        <div className="dark relative min-h-screen overflow-hidden border-b border-blue-500/20 bg-slate-950 pt-24">
          <Public3dTourViewer
            zillowUrl={zillowUrl}
            autoplay={tourSettings.autoplay}
            matterportUrl={matterportUrl}
            iguideInlineUrl={iguideUrl}
            iguideOpenUrl={iguideOpenUrl}
            className="mt-0 max-w-7xl"
          />
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10">
            <motion.div
              animate={{ y: [0, 10, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <ChevronDown className="w-8 h-8 text-blue-400" />
            </motion.div>
          </div>
        </div>
      )}

      {(floorplans.length > 0 || zillowFloorplanUrl || plan3d) && (
        <div className="dark" ref={floorplanRef}><FloorplanSection floorplans={floorplans} zillowUrl={zillowFloorplanUrl} plan3d={plan3d} /></div>
      )}

      {/* Embed Section */}
      {orderedEmbeds.length > 0 && (
        <section ref={embedsRef} id="embeds" className="py-24 px-6 bg-slate-950 border-b border-blue-500/20">
          <div className="max-w-7xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-center mb-16"
            >
              <h2 className="text-4xl md:text-5xl font-bold text-white mb-2 flex items-center justify-center gap-3">
                <Link2 className="w-6 h-6 text-blue-400" />
                Embeds
              </h2>
              <div className="w-24 h-1 bg-blue-500 mx-auto" />
            </motion.div>

            <div className="grid gap-8">
              {orderedEmbeds.map((embed, index) => {
                const value = getEmbedValue(embed);
                if (!value) return null;
                return (
                  <motion.div
                    key={embed.id}
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.5, delay: index * 0.05 }}
                    className="rounded-3xl border border-blue-500/20 bg-slate-900/60 shadow-2xl overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-6 py-4 border-b border-blue-500/20">
                      <div>
                        <h3 className="text-lg font-semibold text-white">{embed.title || `Embed ${index + 1}`}</h3>
                        {featuredEmbedId === embed.id && (
                          <span className="text-[10px] text-blue-300 uppercase tracking-wider">Featured</span>
                        )}
                      </div>
                      {!isEmbedHtml(value) && (
                        <Button variant="outline" size="sm" className="border-blue-500/40 text-blue-300" asChild>
                          <a href={value} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-4 w-4 mr-2" />
                            Open
                          </a>
                        </Button>
                      )}
                    </div>
                    <div className="p-6">
                      {isEmbedHtml(value) ? (
                        <div
                          className="w-full [&_iframe]:w-full [&_iframe]:min-h-[360px] [&_iframe]:rounded-2xl [&_iframe]:border [&_iframe]:border-blue-500/20"
                          dangerouslySetInnerHTML={{ __html: applyAutoplayToEmbedHtml(value) }}
                        />
                      ) : (
                        <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-blue-500/20">
                          <iframe
                            src={appendAutoplayParam(getEmbedUrl(value) || value)}
                            className="w-full h-full border-0"
                            allow="fullscreen; clipboard-write; autoplay"
                            allowFullScreen
                            title={embed.title || `Embed ${index + 1}`}
                          />
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Main Header Section */}
      <section ref={headerRef} id="header" className="relative min-h-screen overflow-hidden border-b border-blue-500/20">
        <div className="absolute inset-0">
          {photos.length > 0 ? (<>
            <img
              src={photos[0]}
              alt="Hero Property"
              loading="eager" fetchPriority="high" decoding="async"
              className="w-full h-full object-cover"
            />
            <PublicPhotoDisclosure photo={photos[0]} renditions={photoRenditions} />
          </>) : (
            <div className="w-full h-full bg-slate-900 flex items-center justify-center">
              <EmptyState icon="photos" title={<>No Image Available</>} size="compact" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
        </div>

        <div className={cn("absolute inset-0 flex flex-col justify-end pb-24 px-6", heroAlignment)}>
          <div className={cn("max-w-7xl mx-auto w-full", heroContentAlign)}>
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.8 }}
              className={cn("flex items-center gap-2 text-blue-400 mb-4", tourSettings.header_position === 'right' && 'justify-end')}
            >
              <MapPin className="w-5 h-5" />
              <span className="text-lg font-medium">
                {shoot?.city}, {shoot?.state} {shoot?.zip}
              </span>
            </motion.div>
            
            <motion.h1
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.8 }}
              className="text-5xl md:text-7xl font-bold tracking-tight mb-6 text-white drop-shadow-2xl"
            >
              {shoot?.address || 'Property Tour'}
            </motion.h1>

            {showVersionBadge && (
              <div className={cn("mb-4 inline-flex", tourSettings.header_position === 'right' && 'justify-end')}>
                <Badge variant="outline" className="uppercase tracking-widest text-xs border-blue-400/50 text-blue-200">
                  {tourSettings.tour_version}
                </Badge>
              </div>
            )}

            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.8 }}
              className={cn("flex flex-wrap items-center gap-6 mb-8", tourSettings.header_position === 'right' && 'justify-end')}
            >
              {beds && (
                <div className="flex items-center gap-2 text-white bg-slate-900/50 backdrop-blur-md px-4 py-2 rounded-full border border-blue-500/30 shadow-lg">
                  <BedDouble className="w-5 h-5 text-blue-400" />
                  <span className="text-lg font-medium">{beds} Beds</span>
                </div>
              )}
              {baths && (
                <div className="flex items-center gap-2 text-white bg-slate-900/50 backdrop-blur-md px-4 py-2 rounded-full border border-blue-500/30 shadow-lg">
                  <Bath className="w-5 h-5 text-blue-400" />
                  <span className="text-lg font-medium">{baths} Baths</span>
                </div>
              )}
              {sqft && (
                <div className="flex items-center gap-2 text-white bg-slate-900/50 backdrop-blur-md px-4 py-2 rounded-full border border-blue-500/30 shadow-lg">
                  <Maximize className="w-5 h-5 text-blue-400" />
                  <span className="text-lg font-medium">{sqft.toLocaleString()} Sq Ft</span>
                </div>
              )}
            </motion.div>
          </div>
        </div>

        <motion.div
          animate={{ y: [0, 10, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2"
        >
          <ChevronDown className="w-8 h-8 text-blue-400" />
        </motion.div>
      </section>

      <PropertyInfoSummary propertyDetails={propertyDetails} variant="neo" />

      {/* Image Gallery Section */}
      {ordinaryMedia(photos, enhancements).length > 0 && (
        <section ref={galleryRef} id="gallery" className="py-24 px-6 bg-slate-950 border-b border-blue-500/20">
          <div className="max-w-7xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-center mb-16"
            >
              <h2 className="text-4xl md:text-5xl font-bold text-white mb-2">
                Gallery
              </h2>
              <div className="w-24 h-1 bg-blue-500 mx-auto" />
            </motion.div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {photos.map((photo, index) => !enhancements.some(group => group.photos.includes(photo)) && (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.05, duration: 0.5 }}
                  className={cn(
                    "relative group cursor-pointer overflow-hidden rounded-2xl border border-blue-500/20 shadow-lg hover:shadow-blue-500/20 transition-all",
                    index === 0 && "col-span-2 row-span-2",
                    index === 5 && "col-span-2"
                  )}
                  onClick={() => openLightbox(index)}
                >
                  <img
                    src={publicTourImageSource(photo, 'grid', photoRenditions)}
                    alt={`Property photo ${index + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover aspect-square group-hover:scale-110 transition-transform duration-700"
                  />
                  <PublicPhotoDisclosure photo={photo} renditions={photoRenditions} />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <span className="text-sm font-medium text-white">View Full</span>
                    <Maximize className="w-4 h-4 text-blue-400" />
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}

      <DigitalEnhancements groups={enhancements} renditions={photoRenditions} />
      {/* Property Details Section */}
      <section ref={detailsRef} id="details" className="py-24 px-6 bg-slate-900 border-b border-blue-500/20">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-2">
              Property Details
            </h2>
            <div className="w-24 h-1 bg-blue-500 mx-auto" />
            {propertyType && (
              <dl className="mt-6">
                <dt className="text-xs font-medium uppercase tracking-widest text-blue-300">Property type</dt>
                <dd className="mt-1 break-words text-lg font-semibold text-white md:text-xl">{propertyType}</dd>
              </dl>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="grid md:grid-cols-3 gap-6"
          >
            {beds && (
              <div className="bg-slate-800/50 border border-blue-500/20 rounded-xl p-6 text-center">
                <BedDouble className="w-8 h-8 text-blue-400 mx-auto mb-2" />
                <div className="text-3xl font-bold text-white mb-1">{beds}</div>
                <div className="text-sm text-slate-400 uppercase tracking-wider">Bedrooms</div>
              </div>
            )}
            {baths && (
              <div className="bg-slate-800/50 border border-blue-500/20 rounded-xl p-6 text-center">
                <Bath className="w-8 h-8 text-blue-400 mx-auto mb-2" />
                <div className="text-3xl font-bold text-white mb-1">{baths}</div>
                <div className="text-sm text-slate-400 uppercase tracking-wider">Bathrooms</div>
              </div>
            )}
            {sqft && (
              <div className="bg-slate-800/50 border border-blue-500/20 rounded-xl p-6 text-center">
                <Maximize className="w-8 h-8 text-blue-400 mx-auto mb-2" />
                <div className="text-3xl font-bold text-white mb-1">{sqft.toLocaleString()}</div>
                <div className="text-sm text-slate-400 uppercase tracking-wider">Square Feet</div>
              </div>
            )}
          </motion.div>

          {propertyDetails?.description && (
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="mt-12 bg-slate-800/50 border border-blue-500/20 rounded-xl p-8"
            >
              <p className="text-slate-300 leading-relaxed">{propertyDetails.description}</p>
            </motion.div>
          )}
        </div>
      </section>

      {/* Video Section */}
      {videoLink && (
        <section ref={videoRef} id="video" className="py-24 px-6 bg-slate-950 border-b border-blue-500/20">
          <div className="max-w-7xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-center mb-16"
            >
              <h2 className="text-4xl md:text-5xl font-bold text-white mb-2">
                Video Tour
              </h2>
              <div className="w-24 h-1 bg-blue-500 mx-auto" />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="relative aspect-video rounded-3xl overflow-hidden border border-blue-500/20 shadow-2xl"
            >
              {getEmbedUrl(videoLink) ? (
                <iframe
                  src={`${getEmbedUrl(videoLink) || ''}${tourSettings.autoplay ? (getEmbedUrl(videoLink)?.includes('?') ? '&' : '?') + 'autoplay=1&mute=1' : ''}`}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope"
                  allowFullScreen
                  loading="lazy"
                  title="Video Tour"
                />
              ) : null}
            </motion.div>
          </div>
        </section>
      )}

      {/* Contact Details Section */}
      <section ref={contactRef} id="contact" className="py-24 px-6 bg-slate-900">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-2">
              Contact Details
            </h2>
            <div className="w-24 h-1 bg-blue-500 mx-auto" />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="bg-slate-800/50 border border-blue-500/20 rounded-3xl p-8 md:p-12 shadow-xl"
          >
            <div className="flex flex-col md:flex-row items-center gap-8 mb-10">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-3xl font-bold text-white shadow-lg">
                <User className="w-12 h-12" />
              </div>
              <div className="text-center md:text-left">
                <h3 className="text-2xl font-bold mb-1 text-white">{shoot?.client_name || 'Listing Agent'}</h3>
                <p className="text-slate-400 mb-4">{shoot?.client_company}</p>
                {tourSettings.realtor_info && (
                  <div className="mt-4 rounded-2xl border border-blue-500/20 bg-slate-900/60 px-4 py-3 text-sm text-slate-300">
                    <div className="flex items-center gap-2 text-blue-200 font-medium mb-1">
                      <Users className="h-4 w-4" />
                      Realtor(s)
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-sm text-slate-300">{tourSettings.realtor_info}</pre>
                  </div>
                )}
                <div className="flex flex-wrap justify-center md:justify-start gap-4">
                  <TourContactNumbers source={shoot} className="text-blue-400" />
                  {shoot?.client_email && (
                    <Button variant="link" className="text-blue-400 hover:text-blue-300 p-0 h-auto">
                      <Mail className="w-4 h-4 mr-2" />
                      {shoot.client_email}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-6 border-t border-blue-500/20 bg-slate-950">
        <div className="max-w-7xl mx-auto flex flex-col items-center justify-center gap-4">
          <p className="text-slate-500 text-xs">
            © 2026 R/E Pro Photos. All Rights Reserved.
          </p>
        </div>
      </footer>

      {/* Lightbox */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] p-0 bg-slate-950 border-none shadow-none sm:rounded-none overflow-hidden">
          <div className="relative w-full h-full flex items-center justify-center min-h-[80vh]">
            <Button
              variant="ghost"
              size="icon"
              className="absolute left-4 top-1/2 -translate-y-1/2 z-50 rounded-full bg-slate-800/50 hover:bg-slate-700/50 text-white h-12 w-12"
              onClick={() => navigateLightbox("prev")}
            >
              <ChevronLeft className="w-8 h-8" />
            </Button>

            <img
              src={photos[lightboxIndex]}
              alt={`Property photo ${lightboxIndex + 1}`}
              decoding="async"
              className="max-w-full max-h-[90vh] object-contain"
            />

            <PublicPhotoDisclosure photo={photos[lightboxIndex]} renditions={photoRenditions} />

            <Button
              variant="ghost"
              size="icon"
              className="absolute right-4 top-1/2 -translate-y-1/2 z-50 rounded-full bg-slate-800/50 hover:bg-slate-700/50 text-white h-12 w-12"
              onClick={() => navigateLightbox("next")}
            >
              <ChevronRight className="w-8 h-8" />
            </Button>

            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 bg-slate-900/80 rounded-full backdrop-blur-sm border border-blue-500/30">
              <span className="text-white text-sm font-medium">
                {lightboxIndex + 1} / {photos.length}
              </span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
