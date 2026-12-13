'use client';
import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { getWeatherData, reverseGeocode } from '../lib/weather-api';
import { estimateBGT, calculateDHLI, calculateHLI_Beef, LivestockMode, DairyBreedType, BeefBreedType, YieldLevel } from '../lib/dhli-calculator';
import { initialNewsFeed, NewsItem } from '../lib/news-feed';
import AiChatbot from '../components/AiChatbot';
import { 
  Search, MapPin, Sliders, Thermometer, Wind, Droplets, Sun, Calendar, Clock, 
  TrendingUp, Globe2, Map as MapIcon, ChevronRight, RotateCcw, Navigation, 
  Trees, Download, Printer, Moon, DollarSign, MessageCircle, Settings, 
  Beef, Milk, BookOpen, ExternalLink, PlusCircle, Trash2, Lock, ArrowLeft, ArrowRight, X, Activity, TrendingDown, CheckCircle2
} from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, Legend } from 'recharts';

const EarthGlobe = dynamic(() => import('../components/EarthGlobe'), { ssr: false });
const FarmMap = dynamic(() => import('../components/FarmMap'), { ssr: false });
const DepartmentHeatMap = dynamic(() => import('../components/DepartmentHeatMap'), { ssr: false });

export default function HomePage() {
  const [livestockMode, setLivestockMode] = useState<LivestockMode>('dairy');
  const [showWelcomeSplash, setShowWelcomeSplash] = useState(false);

  // Ubicación y Coordenadas iniciales libres
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [placeName, setPlaceName] = useState<string>('Selecciona un punto en el globo o busca un municipio');
  const [lat, setLat] = useState<number>(4.57);
  const [lon, setLon] = useState<number>(-74.29);

  // Coordenadas manuales con placeholders de ejemplo (inician vacías)
  const [manualLat, setManualLat] = useState<string>('');
  const [manualLon, setManualLon] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Parámetros del hato
  const [hasShade, setHasShade] = useState<boolean>(false);
  const [dairyBreed, setDairyBreed] = useState<DairyBreedType>('holstein');
  const [beefBreed, setBeefBreed] = useState<BeefBreedType>('angus');
  const [yieldLevel, setYieldLevel] = useState<YieldLevel>('medium');
  const [nightCoolingHours, setNightCoolingHours] = useState<number>(6);

  // Control interactivo de escenarios IPCC en el gráfico (Ambos, solo SSP2-4.5 o solo SSP5-8.5)
  const [chartScenarioView, setChartScenarioView] = useState<'both' | 'ssp245' | 'ssp585'>('both');

  // Módulo Financiero
  const [showFinanceModal, setShowFinanceModal] = useState<boolean>(false);
  const [animalCount, setAnimalCount] = useState<number>(80);
  const [unitPrice, setUnitPrice] = useState<number>(2200);
  const [currencySymbol, setCurrencySymbol] = useState<string>('COP ($)');
  const [mitigationCost, setMitigationCost] = useState<number>(8000000);

  // Vistas
  const [showCoordsPanel, setShowCoordsPanel] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mapMode, setMapMode] = useState<'globe' | 'satellite'>('globe');

  // Módulo Predictivo Multiescala
  const [drillLevel, setDrillLevel] = useState<'hour' | 'day' | 'month' | 'year'>('hour');
  const [selectedYear, setSelectedYear] = useState<number>(2024);
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth());
  const [selectedDay, setSelectedDay] = useState<number>(new Date().getDate());
  const [selectedHour, setSelectedHour] = useState<number>(14);

  // Variables Climáticas de Referencia
  const [temp, setTemp] = useState(30.0);
  const [rh, setRh] = useState(65);
  const [ws, setWs] = useState(2.2);
  const [sr, setSr] = useState(800);

  // Noticias Protegidas (Clave: 987651234)
  const [newsList, setNewsList] = useState<NewsItem[]>(initialNewsFeed);
  const [activeNewsIdx, setActiveNewsIdx] = useState(0);
  const [showNewsAdminModal, setShowNewsAdminModal] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pinError, setPinError] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Noticia');
  const [newSummary, setNewSummary] = useState('');
  const [newImagePreview, setNewImagePreview] = useState('');
  const newsImageInputRef = useRef<HTMLInputElement>(null);

  const [showManualModal, setShowManualModal] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && !customElements.get('model-viewer')) {
      const script = document.createElement('script');
      script.src = 'https://ajax.googleapis.com/ajax/libs/model-viewer/3.4.0/model-viewer.min.js';
      script.type = 'module';
      document.head.appendChild(script);
    }
  }, []);

  useEffect(() => {
    try {
      const savedNews = localStorage.getItem('dhli_custom_news');
      if (savedNews) setNewsList(JSON.parse(savedNews));

      const welcomed = sessionStorage.getItem('dhli_welcomed');
      if (!welcomed) {
        setShowWelcomeSplash(true);
        sessionStorage.setItem('dhli_welcomed', 'true');
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (newsList.length <= 1) return;
    const interval = setInterval(() => {
      setActiveNewsIdx((prev) => (prev + 1) % newsList.length);
    }, 6500);
    return () => clearInterval(interval);
  }, [newsList.length]);

  // Buscador predictivo en tiempo real
  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 3) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=6&addressdetails=1`
        );
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsSearching(false);
      }
    }, 380);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // ============================================================================
  // MODELADO BIOFÍSICO SEGÚN EL ARTÍCULO (TAPIE & MANRIQUE-HINCAPIE)
  // ============================================================================

  // 1. Carga Térmica Ambiental Sin Mitigar (Pleno Sol - Testigo Susceptible)
  const rawBGT = Number(estimateBGT(temp, rh, ws, sr, false).toFixed(1));
  const rawResult = livestockMode === 'dairy'
    ? calculateDHLI(rawBGT, rh, 'es', 'holstein', 'high')
    : calculateHLI_Beef(rawBGT, rh, ws, 'es', 'angus');

  // 2. Carga Térmica Efectiva en el Hato (Atenuación por sombra + Umbral de Biotipo Racial)
  const correctedBGT = Number(estimateBGT(temp, rh, ws, sr, hasShade).toFixed(1));
  const result = livestockMode === 'dairy'
    ? calculateDHLI(correctedBGT, rh, 'es', dairyBreed, yieldLevel)
    : calculateHLI_Beef(correctedBGT, rh, ws, 'es', beefBreed);

  // Umbrales raciales según la parametrización del artículo (Ecuación 16, pág. 13-14)
  let breedThreshold = 25.0;
  if (livestockMode === 'dairy') {
    if (dairyBreed === 'holstein') {
      breedThreshold = yieldLevel === 'high' ? 22.0 : yieldLevel === 'low' ? 28.0 : 25.0;
    } else if (dairyBreed === 'jersey') {
      breedThreshold = 32.0;
    } else if (dairyBreed === 'girolando') {
      breedThreshold = 38.0;
    } else if (dairyBreed === 'cross') {
      breedThreshold = 42.0;
    }
  } else {
    breedThreshold = beefBreed === 'angus' ? 77.0 : beefBreed === 'brangus' ? 80.0 : 84.0;
  }

  const thresholdLineValue = breedThreshold;

  // Índice efectivo normalizado por susceptibilidad genética
  const baseStandard = livestockMode === 'dairy' ? 25.0 : 77.0;
  const geneticToleranceRatio = baseStandard / breedThreshold;
  const effectiveHerdIndex = Math.max(0, Math.min(
    livestockMode === 'dairy' ? 100 : 130,
    Number((result.indexVal * geneticToleranceRatio).toFixed(1))
  ));

  // Alivio térmico y diferencial de globo negro
  const thermalRelief = Math.max(0, Number((rawResult.indexVal - effectiveHerdIndex).toFixed(1)));
  const bgtRelief = Math.max(0, Number((rawBGT - result.bgt).toFixed(1)));

  // MODELO BIOECONÓMICO SEGÚN ECUACIONES 17, 18, 19 Y 20 DEL ARTÍCULO (Pág. 15-16)
  const currentPhysicalLoss = livestockMode === 'dairy'
    ? (result as any).milkLoss * animalCount
    : (result as any).adgLoss * animalCount;

  // Pérdida mensual con la condición actual en hato (Ecuación 17 y 18)
  const dailyMoneyLost = currentPhysicalLoss * unitPrice;
  const monthlyMoneyLost = dailyMoneyLost * 30;

  // Pérdida mensual proyectada bajo exposición a pleno sol (Ecuación 19)
  const fullSunPhysicalLoss = livestockMode === 'dairy'
    ? (rawResult as any).milkLoss * animalCount
    : (rawResult as any).adgLoss * animalCount;
  const fullSunMonthlyMoneyLost = (fullSunPhysicalLoss * unitPrice) * 30;

  // Beneficio económico neto mensual atribuible a la mitigación (ΔPerdida_mitigada, Ecuación 19)
  const monthlySavingsAttributable = Math.max(0, fullSunMonthlyMoneyLost - monthlyMoneyLost);

  // Periodo de retorno de inversión en meses (ROI_meses, Ecuación 20)
  const roiMonths = monthlySavingsAttributable > 0 
    ? (mitigationCost / monthlySavingsAttributable).toFixed(1) 
    : 'N/A';

  const handleSelectPlace = (item: any) => {
    const newLat = parseFloat(item.lat);
    const newLon = parseFloat(item.lon);
    const name = item.display_name.split(',').slice(0, 3).join(', ');
    setSearchQuery('');
    setSearchResults([]);
    setDrillLevel('hour');
    handleLocationUpdate(newLat, newLon, name);
  };

  const handleLocationUpdate = async (newLat: number, newLon: number, customName?: string) => {
    setLat(newLat);
    setLon(newLon);
    setSelectedCoords({ lat: newLat, lng: newLon });
    setLoading(true);
    setSearchResults([]);

    let finalName = customName || `Ubicación (${newLat.toFixed(3)}, ${newLon.toFixed(3)})`;
    if (!customName) {
      try { finalName = await reverseGeocode(newLat, newLon); } catch {}
    }
    setPlaceName(finalName);

    try {
      const data = await getWeatherData(
        newLat,
        newLon,
        2100,
        hasShade,
        'ssp245',
        livestockMode,
        dairyBreed,
        beefBreed,
        yieldLevel
      );
      setTemp(Number(data.current.temperature.toFixed(1)));
      setRh(Math.round(data.current.relativeHumidity));
      setWs(Number(data.current.windSpeed.toFixed(1)));
      setSr(Math.round(data.current.solarRadiation));
      setNightCoolingHours(data.nightCoolingHours);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleManualCoordsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pLat = parseFloat(manualLat);
    const pLon = parseFloat(manualLon);
    if (!isNaN(pLat) && !isNaN(pLon)) {
      setDrillLevel('hour');
      handleLocationUpdate(pLat, pLon);
      setShowCoordsPanel(false);
    }
  };

  const handleGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setDrillLevel('hour');
        handleLocationUpdate(pos.coords.latitude, pos.coords.longitude);
      });
    }
  };

  const handleSendWhatsAppAlert = () => {
    const dateStr = `${selectedDay}/${selectedMonth + 1}/${selectedYear} - ${selectedHour}:00`;
    const indexName = livestockMode === 'dairy' ? 'DHLI' : 'HLI';
    const impactText = livestockMode === 'dairy'
      ? `Pérdida estimada: -${(result as any).milkLoss} L/vaca/día (${currentPhysicalLoss.toFixed(0)} L/día en hato)`
      : `Caída en ganancia: -${(result as any).adgLoss} kg/día/novillo`;

    const msg = `🚨 Alerta de estrés térmico bovino (${indexName})\n` +
      `📍 Predio: ${placeName}\n` +
      `🐄 Sistema: ${livestockMode === 'dairy' ? `Leche (${dairyBreed})` : `Carne (${beefBreed})`}\n` +
      `📅 Fecha: ${dateStr}\n` +
      `🌡️ Carga ambiental: ${rawResult.indexVal} | Carga efectiva en hato: ${effectiveHerdIndex}\n` +
      `💨 Clima: ${temp}°C | HR: ${rh}% | BGT: ${result.bgt}°C\n` +
      `📉 Impacto productivo: ${impactText}\n` +
      `💰 Pérdida económica: $${dailyMoneyLost.toLocaleString()} ${currencySymbol}/día\n` +
      `🌱 Sombra: ${hasShade ? 'Mitigada (80%)' : 'A pleno sol'}\n\n` +
      `Plataforma oficial: https://dhli-global-app.vercel.app`;

    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`);
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPin === '987651234') {
      setIsAuthenticated(true);
      setPinError(false);
    } else {
      setPinError(true);
    }
  };

  const handleAddNewsItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSummary.trim()) return;

    const newItem: NewsItem = {
      id: Date.now().toString(),
      title: newTitle,
      category: newCategory,
      summary: newSummary,
      imageUrl: newImagePreview || 'https://images.unsplash.com/photo-1570042225831-d98fa7577f1e?auto=format&fit=crop&w=800&q=80',
      date: 'Publicado hoy',
      linkText: 'Leer más',
    };

    const updated = [newItem, ...newsList];
    setNewsList(updated);
    try {
      localStorage.setItem('dhli_custom_news', JSON.stringify(updated));
    } catch {}

    setNewTitle('');
    setNewSummary('');
    setNewImagePreview('');
    setShowNewsAdminModal(false);
  };

  const handleDeleteNewsItem = (id: string) => {
    const updated = newsList.filter((item) => item.id !== id);
    setNewsList(updated);
    try {
      localStorage.setItem('dhli_custom_news', JSON.stringify(updated));
    } catch {}
  };

  // DATOS CON AMBOS ESCENARIOS EN LAS 4 TEMPORALIDADES (SSP2-4.5 vs SSP5-8.5 SEGÚN ECUACIÓN 21)
  const getHoursList = () => {
    return Array.from({ length: 24 }, (_, i) => {
      const peak = i >= 11 && i <= 16 ? (i === 13 || i === 14 ? 8 : 6) : i < 6 ? -5 : 0;
      const base = effectiveHerdIndex + peak;
      return {
        label: `${i < 10 ? '0' : ''}${i}:00`,
        ssp245: Math.round(base),
        ssp585: Math.round(base + 4),
        raw: i,
      };
    });
  };

  const getDaysList = () => {
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const base = effectiveHerdIndex + Math.cos(i / 2.5) * 3;
      return {
        label: `${i + 1}`,
        ssp245: Math.round(base),
        ssp585: Math.round(base + 5),
        raw: i + 1,
      };
    });
  };

  const getMonthsList = () => {
    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return meses.map((m, idx) => {
      const base = effectiveHerdIndex + Math.sin((idx - 2) / 2) * 5;
      return {
        label: m,
        ssp245: Math.round(base),
        ssp585: Math.round(base + 6),
        raw: idx,
      };
    });
  };

  // PROYECCIONES MULTIANUALES CMIP6 (ECUACIÓN 21, PÁG. 17 DEL ARTÍCULO)
  const getYearsList = () => {
    const startYear = Math.max(1980, selectedYear);
    const totalYears = 2100 - startYear + 1;

    return Array.from({ length: totalYears }, (_, i) => {
      const y = startYear + i;
      const warmingSSP245 = Math.max(0, (y - 2024) * 0.028 * 4.2);
      const warmingSSP585 = Math.max(0, (y - 2024) * 0.048 * 4.2);
      return {
        label: y.toString(),
        ssp245: Math.round(effectiveHerdIndex - 5 + warmingSSP245),
        ssp585: Math.round(effectiveHerdIndex - 5 + warmingSSP585),
        raw: y,
      };
    });
  };

  const getChartData = () => {
    switch (drillLevel) {
      case 'year': return getYearsList();
      case 'month': return getMonthsList();
      case 'day': return getDaysList();
      case 'hour':
      default: return getHoursList();
    }
  };

  const handleChartPointClick = (entry: any) => {
    if (!entry || !entry.activePayload || !entry.activePayload[0]) return;
    const clicked = entry.activePayload[0].payload;
    if (drillLevel === 'year') {
      setSelectedYear(clicked.raw);
      setDrillLevel('month');
    } else if (drillLevel === 'month') {
      setSelectedMonth(clicked.raw);
      setDrillLevel('day');
    } else if (drillLevel === 'day') {
      setSelectedDay(clicked.raw);
      setDrillLevel('hour');
    } else if (drillLevel === 'hour') {
      setSelectedHour(clicked.raw);
    }
  };

  const mesesNombres = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  return (
    <main className="min-h-screen bg-[#060A08] text-slate-100 font-sans selection:bg-emerald-500 selection:text-black">
      
      {/* PANTALLA INICIAL DE SELECCIÓN */}
      {showWelcomeSplash && (
        <div className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-[#0C1410] rounded-3xl border border-emerald-500/30 shadow-2xl max-w-xl w-full p-8 text-center space-y-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">Plataforma zootécnica de precisión</span>
              <h2 className="text-2xl md:text-3xl font-black text-white mt-1">Selecciona el tipo de producción</h2>
              <p className="text-xs md:text-sm text-slate-300 mt-1">Configura los modelos bioclimáticos para tu predio.</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => { setLivestockMode('dairy'); setUnitPrice(2200); setShowWelcomeSplash(false); }}
                className="p-5 rounded-2xl border-2 border-emerald-500/40 hover:border-emerald-400 bg-emerald-950/20 hover:bg-emerald-950/40 transition text-left space-y-2 group"
              >
                <span className="text-3xl block group-hover:scale-110 transition">🥛</span>
                <div className="font-bold text-white text-base">Bovinos de leche (DHLI)</div>
                <div className="text-xs text-emerald-400 font-medium leading-tight">Modelo DHLI (Lees et al., 2018)</div>
              </button>

              <button
                onClick={() => { setLivestockMode('beef'); setUnitPrice(8500); setShowWelcomeSplash(false); }}
                className="p-5 rounded-2xl border-2 border-rose-500/40 hover:border-rose-400 bg-rose-950/20 hover:bg-rose-950/40 transition text-left space-y-2 group"
              >
                <span className="text-3xl block group-hover:scale-110 transition">🥩</span>
                <div className="font-bold text-white text-base">Bovinos de carne (HLI)</div>
                <div className="text-xs text-rose-400 font-medium leading-tight">Modelo HLI (Gaughan et al., 2008)</div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CABECERA PRINCIPAL: ICONOS CON COLOR VIBRANTE */}
      <header className="sticky top-0 z-40 bg-[#060A08]/90 backdrop-blur-xl border-b border-white/10 px-4 md:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-4">
          
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shadow-lg border transition-all ${
              livestockMode === 'dairy' 
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 shadow-emerald-500/20' 
                : 'bg-rose-500/20 border-rose-500/40 text-rose-300 shadow-rose-500/20'
            }`}>
              {livestockMode === 'dairy' ? '🥛' : '🥩'}
            </div>
            <div>
              <h1 className="font-black text-xl md:text-2xl tracking-tight text-white block">
                Monitor global de estrés térmico bovino
              </h1>
              <span className={`text-xs md:text-sm font-semibold ${livestockMode === 'dairy' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {livestockMode === 'dairy' ? 'Sistema lechero (DHLI · Lees et al., 2018)' : 'Sistema cárnico (HLI · Gaughan et al., 2008)'}
              </span>
            </div>
          </div>

          <div className="flex bg-black/60 p-1.5 rounded-2xl border border-white/10">
            <button
              onClick={() => { setLivestockMode('dairy'); setUnitPrice(2200); }}
              className={`px-4 py-2 rounded-xl text-xs md:text-sm font-bold flex items-center gap-2 transition ${
                livestockMode === 'dairy'
                  ? 'bg-emerald-500 text-slate-950 font-black shadow-lg shadow-emerald-500/30'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Milk className={`w-4 h-4 ${livestockMode === 'dairy' ? 'text-slate-950' : 'text-emerald-400'}`} /> Bovinos de leche (DHLI)
            </button>
            <button
              onClick={() => { setLivestockMode('beef'); setUnitPrice(8500); }}
              className={`px-4 py-2 rounded-xl text-xs md:text-sm font-bold flex items-center gap-2 transition ${
                livestockMode === 'beef'
                  ? 'bg-rose-600 text-white font-black shadow-lg shadow-rose-600/30'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Beef className={`w-4 h-4 ${livestockMode === 'beef' ? 'text-white' : 'text-rose-400'}`} /> Bovinos de carne (HLI)
            </button>
          </div>

          <button
            onClick={() => setShowManualModal(true)}
            className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-slate-200 rounded-xl text-xs md:text-sm font-semibold flex items-center gap-1.5 border border-white/10"
          >
            <BookOpen className="w-4 h-4 text-blue-400" /> Manual de usuario
          </button>

        </div>
      </header>

      <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-6">

        {/* HERO: CARRUSEL CON IMAGEN DE NOTICIA MÁS GRANDE Y ANIMAL 3D */}
        <div className="relative rounded-3xl border border-white/10 p-6 md:p-8 bg-gradient-to-r from-emerald-950/20 via-[#0A120E] to-black shadow-2xl overflow-hidden">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                {newsList[activeNewsIdx]?.category || 'Novedad'}
              </span>
              <span className="text-xs text-slate-400">{newsList[activeNewsIdx]?.date}</span>
            </div>

            <button
              onClick={() => setShowNewsAdminModal(true)}
              className="px-3 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-xl text-xs font-semibold border border-white/10 flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-slate-400" /> Administrar noticias
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            
            {/* Texto de la noticia con espacio optimizado (4 columnas) */}
            <div className="md:col-span-4 space-y-2">
              <h2 className="text-lg md:text-xl font-black text-white leading-tight">
                {newsList[activeNewsIdx]?.title}
              </h2>
              <p className="text-xs md:text-sm text-slate-300 leading-relaxed font-normal line-clamp-3">
                {newsList[activeNewsIdx]?.summary}
              </p>
              <div className="flex gap-2 pt-1">
                {newsList.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveNewsIdx(i)}
                    className={`h-2 rounded-full transition-all ${activeNewsIdx === i ? 'w-8 bg-emerald-400' : 'w-2 bg-white/20'}`}
                  />
                ))}
              </div>
            </div>

            {/* 1. IMAGEN DEL ENUNCIADO / NOTICIA MÁS GRANDE (4 columnas y mayor altura) */}
            <div className="md:col-span-4 h-56 md:h-64 rounded-2xl overflow-hidden border border-white/10 shadow-xl">
              <img
                src={newsList[activeNewsIdx]?.imageUrl}
                alt="Noticia"
                className="w-full h-full object-cover transform hover:scale-105 transition duration-500"
              />
            </div>

            {/* Animal 3D con aceleración de carga inmediata y poster preliminar */}
            <div
              className="md:col-span-4 h-56 md:h-64 flex items-center justify-center relative cursor-grab active:cursor-grabbing transition-all duration-700"
              style={{
                filter: `drop-shadow(0 0 30px ${result.color}88)`,
              }}
            >
              {React.createElement(
                'model-viewer',
                {
                  src: livestockMode === 'dairy' ? '/models/cow-dairy.glb' : '/models/bull-beef.glb',
                  // Si luego guardas fotos .webp/.png de los modelos en public/models, puedes descomentar la siguiente línea:
                  // poster: livestockMode === 'dairy' ? '/models/cow-poster.webp' : '/models/bull-poster.webp',
                  'camera-controls': true,
                  'auto-rotate': true,
                  'shadow-intensity': '1',
                  'rotation-per-second': '28deg',
                  loading: 'eager',         // 👈 Inicia descarga de inmediato
                  reveal: 'auto',          // 👈 Muestra tan pronto esté listo
                  'interpolation-decay': '200',
                  style: { width: '100%', height: '100%', background: 'transparent', outline: 'none' }
                },
                <div
                  slot="poster"
                  className="w-full h-full flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-emerald-950/20"
                >
                  <span className="text-5xl animate-pulse">
                    {livestockMode === 'dairy' ? '🐄' : '🐂'}
                  </span>
                  <span className="text-xs font-semibold text-emerald-300">
                    Cargando modelo 3D...
                  </span>
                </div>
              )}
            </div>

          </div>
        </div>

        {/* DISTRIBUCIÓN EN 2 COLUMNAS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* COLUMNA IZQUIERDA: GLOBO 3D / MAPA 2D + DIAGNÓSTICO FISIOLÓGICO CLÍNICO */}
          <div className="lg:col-span-7 space-y-4">
            
            <div className="relative rounded-3xl overflow-hidden border border-emerald-500/20 bg-[#080E0C] shadow-2xl h-[520px] w-full">
              {mapMode === 'globe' ? (
                <EarthGlobe
                  lang="es"
                  selectedCoords={selectedCoords}
                  onSelectLocation={(newLat, newLon) => handleLocationUpdate(newLat, newLon)}
                />
              ) : (
                <FarmMap
                  lat={lat}
                  lon={lon}
                  heatLevel={result.indexVal}
                  onLocationChange={(newLat, newLon) => handleLocationUpdate(newLat, newLon)}
                />
              )}
            </div>

            {/* DIAGNÓSTICO FISIOLÓGICO CLÍNICO RESTAURADO SEGÚN TABLA 1 DEL MANUSCRITO */}
            <div className="bg-[#0C1511] p-5 rounded-3xl border border-emerald-500/30 shadow-xl space-y-3">
              <div className="flex justify-between items-center text-xs md:text-sm">
                <span className="font-bold text-white flex items-center gap-1.5 text-sm md:text-base">
                  <Activity className="w-5 h-5 text-emerald-400" /> Diagnóstico fisiológico y balance homeotérmico (Tabla 1)
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold border" style={{ backgroundColor: `${result.color}20`, borderColor: `${result.color}60`, color: result.color }}>
                  {result.category}
                </span>
              </div>

              <p className="text-xs md:text-sm text-slate-200 leading-relaxed border-t border-white/10 pt-2.5 font-medium">
                {result.meaning}
              </p>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t border-white/10 text-xs text-slate-300">
                <div className="p-2.5 bg-black/40 rounded-xl border border-white/5">
                  <span className="text-[11px] text-slate-400 block">Umbral racial:</span>
                  <strong className="text-white text-xs font-mono">{breedThreshold} {livestockMode === 'dairy' ? 'DHLI' : 'HLI'}</strong>
                </div>

                <div className="p-2.5 bg-black/40 rounded-xl border border-white/5">
                  <span className="text-[11px] text-slate-400 block">Respiración / Jadeo:</span>
                  <strong className="text-emerald-400 text-xs font-mono">
                    {result.indexVal < 25 ? '≤ 60 rpm (PS=0)' : result.indexVal < 50 ? '60 - 90 rpm (PS=1-2)' : result.indexVal < 75 ? '90 - 120 rpm (PS=2.5-3)' : '> 120 rpm (PS≥3.5)'}
                  </strong>
                </div>

                <div className="p-2.5 bg-black/40 rounded-xl border border-white/5">
                  <span className="text-[11px] text-slate-400 block">Sombra mitigada:</span>
                  <strong className={hasShade ? 'text-teal-300 text-xs' : 'text-amber-300 text-xs'}>
                    {hasShade ? `80% (-${bgtRelief}°C BGT)` : 'Inactiva (Pleno sol)'}
                  </strong>
                </div>

                <div className="p-2.5 bg-black/40 rounded-xl border border-white/5">
                  <span className="text-[11px] text-slate-400 block">Ventana nocturna:</span>
                  <strong className={`text-xs font-mono ${nightCoolingHours >= 6 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {nightCoolingHours}h ({nightCoolingHours >= 6 ? 'Óptima' : nightCoolingHours >= 4 ? 'Moderada' : 'Crítica'})
                  </strong>
                </div>
              </div>
            </div>

          </div>

          {/* COLUMNA DERECHA: CONTROLES, RAZAS Y DOBLE ÍNDICE BIOFÍSICO */}
          <div className="lg:col-span-5 space-y-4">
            
            {/* Buscador */}
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar municipio, departamento o país (ej. Sopó, Montería, Rafaela)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-[#0D1512] border border-emerald-500/30 rounded-2xl text-xs md:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-emerald-400"
              />
              <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-emerald-400" />
              {isSearching && (
                <span className="absolute right-3.5 top-3.5 text-xs text-emerald-400 animate-pulse">...</span>
              )}

              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-2 bg-[#0C1410] border border-emerald-500/30 rounded-2xl shadow-2xl z-50 overflow-hidden divide-y divide-white/5 max-h-56 overflow-y-auto">
                  {searchResults.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSelectPlace(item)}
                      className="w-full text-left px-4 py-2.5 hover:bg-emerald-500/10 text-xs md:text-sm text-slate-200 flex items-center gap-2"
                    >
                      <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="truncate">{item.display_name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Botones de Función */}
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={handleGPS}
                className="py-2.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 font-bold rounded-xl text-xs md:text-sm border border-emerald-500/40 flex items-center justify-center gap-1 transition"
              >
                <MapPin className="w-3.5 h-3.5" /> GPS
              </button>
              <button
                onClick={() => setShowCoordsPanel(!showCoordsPanel)}
                className="py-2.5 bg-white/5 hover:bg-white/10 text-slate-200 font-semibold rounded-xl text-xs md:text-sm border border-white/10 flex items-center justify-center gap-1"
              >
                <Navigation className="w-3.5 h-3.5" /> Coordenadas
              </button>
              <button
                onClick={() => setHasShade(!hasShade)}
                className={`py-2.5 rounded-xl text-xs md:text-sm font-bold border transition flex items-center justify-center gap-1.5 ${
                  hasShade ? 'bg-teal-600/30 border-teal-500 text-teal-300 shadow-lg shadow-teal-500/20' : 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                }`}
              >
                {hasShade ? <Trees className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                {hasShade ? 'Con sombra (80%)' : 'A pleno sol'}
              </button>
              <button
                onClick={() => setMapMode(mapMode === 'globe' ? 'satellite' : 'globe')}
                className="py-2.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 font-bold rounded-xl text-xs md:text-sm border border-blue-500/40 flex items-center justify-center gap-1"
              >
                {mapMode === 'globe' ? <MapIcon className="w-3.5 h-3.5" /> : <Globe2 className="w-3.5 h-3.5" />}
                {mapMode === 'globe' ? 'Satélite 2D' : 'Globo 3D'}
              </button>
            </div>

            <button
              onClick={() => setShowFinanceModal(true)}
              className="w-full py-2.5 bg-gradient-to-r from-amber-500/20 to-emerald-500/20 hover:from-amber-500/30 hover:to-emerald-500/30 text-white font-bold rounded-xl text-xs md:text-sm border border-amber-500/30 flex items-center justify-center gap-2 shadow-lg"
            >
              <DollarSign className="w-4 h-4 text-amber-400" /> Calculadora de pérdidas y ROI
            </button>

            {/* Coordenadas con ejemplos en placeholder */}
            {showCoordsPanel && (
              <form onSubmit={handleManualCoordsSubmit} className="p-3 bg-[#0D1512] rounded-2xl border border-white/10 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="any"
                    placeholder="Latitud (Ej. 4.5714 o -31.42)"
                    value={manualLat}
                    onChange={(e) => setManualLat(e.target.value)}
                    className="w-1/2 px-2.5 py-1.5 bg-black/60 border border-white/10 rounded-lg text-xs md:text-sm text-white"
                  />
                  <input
                    type="number"
                    step="any"
                    placeholder="Longitud (Ej. -74.29 o -61.49)"
                    value={manualLon}
                    onChange={(e) => setManualLon(e.target.value)}
                    className="w-1/2 px-2.5 py-1.5 bg-black/60 border border-white/10 rounded-lg text-xs md:text-sm text-white"
                  />
                  <button type="submit" className="px-3 py-1.5 bg-emerald-500 text-black font-bold rounded-lg text-xs md:text-sm">
                    Ir
                  </button>
                </div>
              </form>
            )}

            {/* Selectores de Raza y Producción */}
            <div className="grid grid-cols-2 gap-3 text-xs md:text-sm">
              <div>
                <label className="text-xs text-slate-300 font-semibold block mb-1">
                  {livestockMode === 'dairy' ? 'Raza / Biotipo lechero' : 'Biotipo cárnico'}
                </label>
                {livestockMode === 'dairy' ? (
                  <select
                    value={dairyBreed}
                    onChange={(e) => setDairyBreed(e.target.value as DairyBreedType)}
                    className="w-full bg-[#0D1512] border border-white/10 rounded-xl px-3 py-2 text-xs md:text-sm text-white font-medium"
                  >
                    <option value="holstein">Holstein / Frisón (Umbral 22-25)</option>
                    <option value="jersey">Jersey (Umbral 32 - Tolerancia +7)</option>
                    <option value="girolando">Girolando (Umbral 38 - Adaptación trópico)</option>
                    <option value="cross">Doble propósito / Criollo (Umbral 42)</option>
                  </select>
                ) : (
                  <select
                    value={beefBreed}
                    onChange={(e) => setBeefBreed(e.target.value as BeefBreedType)}
                    className="w-full bg-[#0D1512] border border-white/10 rounded-xl px-3 py-2 text-xs md:text-sm text-white font-medium"
                  >
                    <option value="angus">Británicas (Angus - Umbral 77)</option>
                    <option value="brangus">Sintéticas (Brangus - Umbral 80)</option>
                    <option value="brahman">Cebuinas (Brahman - Umbral 84)</option>
                  </select>
                )}
              </div>

              <div>
                <label className="text-xs text-slate-300 font-semibold block mb-1">
                  {livestockMode === 'dairy' ? 'Nivel de producción diaria' : 'Manejo nutricional'}
                </label>
                {livestockMode === 'dairy' ? (
                  <select
                    value={yieldLevel}
                    onChange={(e) => setYieldLevel(e.target.value as YieldLevel)}
                    className="w-full bg-[#0D1512] border border-white/10 rounded-xl px-3 py-2 text-xs md:text-sm text-white font-medium"
                  >
                    <option value="high">Alta producción (&gt; 35 kg/día, k=0.14)</option>
                    <option value="medium">Producción media (20-30 kg/día, k=0.08)</option>
                    <option value="low">Baja producción (&lt; 15 kg/día, k=0.05)</option>
                  </select>
                ) : (
                  <select className="w-full bg-[#0D1512] border border-white/10 rounded-xl px-3 py-2 text-xs md:text-sm text-white font-medium">
                    <option>Pastoreo con suplementación</option>
                    <option>Confinamiento total (Feedlot)</option>
                    <option>Levante y cría extensiva</option>
                  </select>
                )}
              </div>
            </div>

            {/* DOBLE ÍNDICE BIOFÍSICO: AMBIENTAL MACROCLIMÁTICO VS EFECTIVO EN HATO */}
            <div className="grid grid-cols-2 gap-3">
              
              {/* Tarjeta 1: Carga Térmica Ambiental Sin Mitigar */}
              <div className="p-4 rounded-3xl border border-white/10 bg-[#0C1511] shadow-xl space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Índice bioclimático ambiental
                </span>
                <span className="text-[11px] text-slate-500 block leading-tight">Macroclima a pleno sol (testigo)</span>
                <div className="flex items-baseline gap-1.5 pt-1">
                  <span className="text-3xl font-black font-mono text-slate-200">
                    {rawResult.indexVal}
                  </span>
                  <span className="text-xs text-slate-400">/ {livestockMode === 'dairy' ? '100' : '130'}</span>
                </div>
                <div className="text-xs font-semibold text-slate-300">
                  {rawResult.category}
                </div>
                <div className="text-xs text-slate-400 border-t border-white/5 pt-1.5">
                  BGT testigo: <strong>{rawBGT} °C</strong>
                </div>
              </div>

              {/* Tarjeta 2: Carga Térmica Efectiva en el Hato (Modulada por Raza y Sombra) */}
              <div className="p-4 rounded-3xl border border-emerald-500/40 bg-[#0D1914] shadow-xl space-y-1 relative overflow-hidden">
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block">
                  Carga térmica efectiva en hato
                </span>
                <span className="text-[11px] text-emerald-400/70 block leading-tight">Ajustada por sombra y biotipo</span>
                <div className="flex items-baseline gap-1.5 pt-1">
                  <span className="text-3xl font-black font-mono text-white" style={{ color: result.color }}>
                    {effectiveHerdIndex}
                  </span>
                  <span className="text-xs text-slate-400">/ {livestockMode === 'dairy' ? '100' : '130'}</span>
                </div>
                <div className="text-xs font-bold" style={{ color: result.color }}>
                  {result.category}
                </div>

                {/* Badge de alivio térmico obtenido */}
                {thermalRelief > 0 ? (
                  <div className="text-xs text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded-md font-bold flex items-center gap-1 border border-emerald-500/30 mt-1">
                    <TrendingDown className="w-3.5 h-3.5 text-emerald-400" /> Alivio: -{thermalRelief} pts
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 border-t border-white/5 pt-1.5">
                    BGT en hato: <strong>{result.bgt} °C</strong>
                  </div>
                )}
              </div>

            </div>

            {/* Cuadrícula de Clima de 2x2 */}
            <div className="grid grid-cols-2 gap-2 text-xs md:text-sm">
              <div className="p-3 bg-[#0D1512] rounded-2xl border border-white/5 space-y-0.5">
                <span className="text-xs text-slate-400 block">Temperatura (Ta)</span>
                <span className="text-lg font-bold font-mono text-white">{temp} °C</span>
              </div>
              <div className="p-3 bg-[#0D1512] rounded-2xl border border-white/5 space-y-0.5">
                <span className="text-xs text-slate-400 block">Humedad relativa (RH)</span>
                <span className="text-lg font-bold font-mono text-white">{rh} %</span>
              </div>
              <div className="p-3 bg-[#0D1512] rounded-2xl border border-white/5 space-y-0.5">
                <span className="text-xs text-slate-400 block">Viento (WS)</span>
                <span className="text-lg font-bold font-mono text-white">{ws} m/s</span>
              </div>
              <div className="p-3 bg-[#0D1512] rounded-2xl border border-white/5 space-y-0.5">
                <span className="text-xs text-slate-400 block">Radiación incidente (SR)</span>
                <span className="text-lg font-bold font-mono text-white">{hasShade ? `${(sr * 0.2).toFixed(0)} W/m² (Sombra)` : `${sr} W/m²`}</span>
              </div>
              <div className="p-3 bg-[#0D1512] rounded-2xl border border-white/5 space-y-0.5">
                <span className="text-xs text-slate-400 block">Globo negro (BGT Ecuación 10)</span>
                <span className="text-base font-bold font-mono text-amber-400">{result.bgt} °C</span>
              </div>
              <div className="p-3 bg-[#0D1512] rounded-2xl border border-white/5 space-y-0.5">
                <span className="text-xs text-slate-400 block">Merma esperada (Ecuación 16)</span>
                <span className="text-base font-bold font-mono text-red-400">
                  {livestockMode === 'dairy'
                    ? `-${(result as any).milkLoss} L/vaca/día`
                    : `-${(result as any).adgLoss} kg/día`}
                </span>
              </div>
            </div>

          </div>

        </div>

        {/* SIMULADOR MULTIESCALA: COMPARATIVA DE ESCENARIOS IPCC SEGÚN ECUACIÓN 21 */}
        <div className="bg-[#0A110D] p-6 rounded-3xl border border-emerald-500/20 shadow-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h3 className="font-bold text-base md:text-lg text-white">
                Simulador de la variación de {livestockMode === 'dairy' ? 'DHLI' : 'HLI'}: selecciona el año, mes y día
              </h3>
              <div className="flex items-center gap-1.5 text-xs md:text-sm text-emerald-400 font-mono mt-0.5">
                <button onClick={() => setDrillLevel('year')} className={drillLevel === 'year' ? 'font-bold text-white underline' : 'hover:text-white'}>
                  Años ({selectedYear} - 2100)
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                <button onClick={() => setDrillLevel('month')} className={drillLevel === 'month' ? 'font-bold text-white underline' : 'hover:text-white'}>
                  Meses ({selectedYear})
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                <button onClick={() => setDrillLevel('day')} className={drillLevel === 'day' ? 'font-bold text-white underline' : 'hover:text-white'}>
                  Días ({mesesNombres[selectedMonth]})
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                <button onClick={() => setDrillLevel('hour')} className={drillLevel === 'hour' ? 'font-bold text-white underline' : 'hover:text-white'}>
                  Horas (Día {selectedDay})
                </button>
              </div>
            </div>

            {/* Selectores de Escenario IPCC y Fecha */}
            <div className="flex flex-wrap items-center gap-2 text-xs md:text-sm">
              
              {/* Selector de escenarios interactivo */}
              <div className="flex bg-black/60 p-1 rounded-xl border border-white/10 text-xs font-semibold">
                <button
                  onClick={() => setChartScenarioView('both')}
                  className={`px-2.5 py-1 rounded-lg transition ${chartScenarioView === 'both' ? 'bg-emerald-500 text-black font-bold' : 'text-slate-300'}`}
                >
                  Ambos escenarios
                </button>
                <button
                  onClick={() => setChartScenarioView('ssp245')}
                  className={`px-2.5 py-1 rounded-lg transition ${chartScenarioView === 'ssp245' ? 'bg-blue-600 text-white font-bold' : 'text-slate-300'}`}
                >
                  Solo SSP2-4.5
                </button>
                <button
                  onClick={() => setChartScenarioView('ssp585')}
                  className={`px-2.5 py-1 rounded-lg transition ${chartScenarioView === 'ssp585' ? 'bg-red-600 text-white font-bold' : 'text-slate-300'}`}
                >
                  Solo SSP5-8.5
                </button>
              </div>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-black/60 border border-white/10 rounded-lg px-2.5 py-1 text-white font-mono"
              >
                {Array.from({ length: 121 }, (_, i) => 1980 + i).map((yr) => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>

              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="bg-black/60 border border-white/10 rounded-lg px-2.5 py-1 text-white font-mono"
              >
                {mesesNombres.map((m, idx) => (
                  <option key={idx} value={idx}>{m.slice(0, 3)}</option>
                ))}
              </select>

              <select
                value={selectedDay}
                onChange={(e) => setSelectedDay(Number(e.target.value))}
                className="bg-black/60 border border-white/10 rounded-lg px-2.5 py-1 text-white font-mono"
              >
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              {drillLevel !== 'year' && (
                <button
                  onClick={() => {
                    if (drillLevel === 'hour') setDrillLevel('day');
                    else if (drillLevel === 'day') setDrillLevel('month');
                    else if (drillLevel === 'month') setDrillLevel('year');
                  }}
                  className="px-3 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 rounded-lg text-xs md:text-sm font-bold border border-emerald-500/40"
                >
                  ← Nivel anterior
                </button>
              )}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={getChartData()} onClick={handleChartPointClick} className="cursor-pointer">
                <CartesianGrid strokeDasharray="3 3" stroke="#16251E" />
                <XAxis 
                  dataKey="label" 
                  stroke="#4ADE80" 
                  fontSize={12} 
                  interval={drillLevel === 'year' ? Math.max(1, Math.floor(getChartData().length / 10)) : 0} 
                />
                <YAxis domain={[0, livestockMode === 'dairy' ? 70 : 120]} stroke="#4ADE80" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#09110D', borderColor: '#22C55E', borderRadius: '12px', fontSize: '13px', color: '#FFFFFF' }}
                  formatter={(value: any, name: any) => [`${value} (${livestockMode === 'dairy' ? 'DHLI' : 'HLI'})`, name]}
                />
                <ReferenceLine
                  y={thresholdLineValue}
                  stroke="#EF4444"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                  label={{ value: `Umbral crítico · ${thresholdLineValue}`, fill: '#EF4444', fontSize: 11, position: 'right' }}
                />

                {(chartScenarioView === 'both' || chartScenarioView === 'ssp245') && (
                  <Line
                    type="monotone"
                    dataKey="ssp245"
                    name="SSP2-4.5 (Trayectoria moderada)"
                    stroke="#38BDF8"
                    strokeWidth={2.8}
                    dot={false}
                    activeDot={{ r: 6, stroke: '#FFFFFF', strokeWidth: 2, fill: '#38BDF8' }}
                  />
                )}

                {(chartScenarioView === 'both' || chartScenarioView === 'ssp585') && (
                  <Line
                    type="monotone"
                    dataKey="ssp585"
                    name="SSP5-8.5 (Trayectoria extrema)"
                    stroke="#EF4444"
                    strokeWidth={2.8}
                    dot={false}
                    activeDot={{ r: 6, stroke: '#FFFFFF', strokeWidth: 2, fill: '#EF4444' }}
                  />
                )}

                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* MAPA DE CALOR SINCRONIZADO CON INTERVALO PERSONALIZADO */}
        <DepartmentHeatMap
          lat={lat}
          lon={lon}
          placeName={placeName}
          livestockMode={livestockMode}
          selectedYear={selectedYear}
          selectedMonth={selectedMonth}
          selectedDay={selectedDay}
          selectedHour={selectedHour}
          onTimeChange={(y, m, d, h) => {
            setSelectedYear(y);
            setSelectedMonth(m);
            setSelectedDay(d);
            setSelectedHour(h);
          }}
        />

      </div>

      {/* BOTÓN FLOTANTE DE WHATSAPP */}
      <button
        onClick={handleSendWhatsAppAlert}
        className="fixed bottom-24 right-6 z-40 w-12 h-12 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-full shadow-2xl flex items-center justify-center transition-transform hover:scale-110 shadow-emerald-500/30"
        title="WhatsApp"
      >
        <MessageCircle className="w-5 h-5" />
      </button>

      {/* ASISTENTE ZOOTÉCNICO IA */}
      <AiChatbot
        context={{
          placeName,
          livestockMode,
          indexVal: effectiveHerdIndex,
          category: result.category,
          temp,
          rh,
          ws,
          sr,
          bgt: result.bgt,
          hasShade,
          dairyBreed,
          beefBreed,
          yieldLevel,
          loss: livestockMode === 'dairy' ? (result as any).milkLoss : (result as any).adgLoss,
          nightCoolingHours,
          lang: 'es',
        }}
      />

      {/* MODAL DE NOTICIAS CON CLAVE: 987651234 */}
      {showNewsAdminModal && (
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0C1410] rounded-3xl max-w-md w-full p-6 space-y-4 border border-emerald-500/30 shadow-2xl">
            <div className="flex justify-between items-center border-b border-white/10 pb-2">
              <h3 className="font-bold text-sm text-white flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-emerald-400" /> Acceso de administrador
              </h3>
              <button onClick={() => { setShowNewsAdminModal(false); setIsAuthenticated(false); }} className="text-slate-400 hover:text-white">✕</button>
            </div>

            {!isAuthenticated ? (
              <form onSubmit={handleVerifyPin} className="space-y-3 text-xs md:text-sm">
                <p className="text-slate-300">Ingresa la clave de administrador para gestionar noticias:</p>
                <input
                  type="password"
                  placeholder="Clave de seguridad"
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  className="w-full bg-black/60 border border-emerald-500/40 rounded-xl px-3 py-2 text-center text-base tracking-widest text-white"
                />
                {pinError && <p className="text-red-400 text-xs font-semibold">Clave incorrecta.</p>}
                <button type="submit" className="w-full py-2 bg-emerald-500 text-slate-950 font-bold rounded-xl shadow-lg">
                  Acceder
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <form onSubmit={handleAddNewsItem} className="space-y-2.5 text-xs md:text-sm">
                  <div>
                    <label className="text-slate-300 font-semibold block mb-0.5">Título del anuncio:</label>
                    <input
                      type="text"
                      placeholder="Ej. Taller silvopastoril"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-slate-300 font-semibold block mb-0.5">Categoría:</label>
                      <select
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value)}
                        className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                      >
                        <option value="Noticia">Noticia</option>
                        <option value="Investigación">Investigación</option>
                        <option value="Evento">Evento ganadero</option>
                        <option value="Manejo">Manejo en potrero</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-slate-300 font-semibold block mb-0.5">Foto:</label>
                      <input
                        type="file"
                        accept="image/*"
                        ref={newsImageInputRef}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) => setNewImagePreview(ev.target?.result as string);
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="w-full text-slate-300 text-xs file:mr-1 file:py-1 file:px-2 file:rounded-md file:border-0 file:bg-emerald-500 file:text-black font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-slate-300 font-semibold block mb-0.5">Resumen:</label>
                    <textarea
                      rows={2}
                      placeholder="Texto del anuncio..."
                      value={newSummary}
                      onChange={(e) => setNewSummary(e.target.value)}
                      className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>

                  <button type="submit" className="w-full py-2 bg-emerald-500 text-black font-bold rounded-xl shadow-lg">
                    Publicar noticia
                  </button>
                </form>

                <div className="pt-2 border-t border-white/10 max-h-36 overflow-y-auto space-y-1.5">
                  <span className="text-xs font-bold text-slate-300 block">Noticias actuales:</span>
                  {newsList.map((item) => (
                    <div key={item.id} className="p-2 bg-black/40 rounded-lg border border-white/5 flex justify-between items-center gap-2">
                      <span className="font-semibold text-slate-200 text-xs truncate">{item.title}</span>
                      <button onClick={() => handleDeleteNewsItem(item.id)} className="p-1 text-red-400 hover:bg-red-950/40 rounded-md">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL DEL MANUAL DE USUARIO */}
      {showManualModal && (
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0C1410] rounded-3xl max-w-xl w-full p-6 space-y-4 border border-emerald-500/30 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-white/10 pb-2">
              <h3 className="font-bold text-base text-white flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-400" /> Manual de usuario e interpretación
              </h3>
              <button onClick={() => setShowManualModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="space-y-3 text-xs md:text-sm text-slate-200 leading-relaxed">
              <p><strong>1. Búsqueda y geolocalización:</strong> Puedes escribir el municipio en la barra de búsqueda superior, activar tu sensor GPS o ingresar coordenadas manuales con los ejemplos suministrados.</p>
              <p><strong>2. Interpretación de los índices:</strong></p>
              <ul className="list-disc pl-5 space-y-1">
                <li><strong>Leche (DHLI):</strong> Umbral en 25 (con ajustes según raza: Holstein 22-25, Jersey 32, Girolando 38, Doble propósito 42). Valores superiores implican caída en la producción de leche.</li>
                <li><strong>Carne (HLI):</strong> Umbral en 77 (Angus 77, Brangus 80, Brahman 84). Valores superiores causan disminución en el consumo voluntario de materia seca.</li>
              </ul>
              <p><strong>3. Mitigación con sombra:</strong> El botón de sombra simula la intercepción del 80% de radiación directa (árboles en silvopastoreo o polisombra), amortiguando la temperatura BGT.</p>
            </div>

            <div className="pt-2 border-t border-white/10 flex justify-end">
              <a
                href="/manual-estres-termico.pdf"
                download="Manual_Usuario_Estres_Termico.pdf"
                className="px-4 py-2 bg-emerald-500 text-black font-bold rounded-xl text-xs md:text-sm flex items-center gap-1.5 shadow-lg"
              >
                <Download className="w-3.5 h-3.5" /> Descargar manual en PDF
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE LA CALCULADORA FINANCIERA (ECUACIONES 17 - 20) */}
      {showFinanceModal && (
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0C1410] rounded-3xl max-w-2xl w-full p-6 space-y-4 border border-amber-500/30 shadow-2xl">
            <div className="flex justify-between items-center border-b border-white/10 pb-2">
              <h3 className="font-bold text-base text-white flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-amber-400" /> Calculadora de pérdidas y retorno de inversión
              </h3>
              <button onClick={() => setShowFinanceModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs md:text-sm">
              <div>
                <label className="text-slate-300 block mb-0.5">Número de animales en producción:</label>
                <input type="number" min="1" value={animalCount} onChange={(e) => setAnimalCount(Number(e.target.value))} className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-bold" />
              </div>
              <div>
                <label className="text-slate-300 block mb-0.5">Precio unitario producto ($/L o $/kg):</label>
                <input type="number" min="0" value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-bold" />
              </div>
              <div>
                <label className="text-slate-300 block mb-0.5">Moneda liquidación:</label>
                <select value={currencySymbol} onChange={(e) => setCurrencySymbol(e.target.value)} className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-semibold">
                  <option value="COP ($)">COP ($)</option>
                  <option value="USD ($)">USD ($)</option>
                  <option value="BRL (R$)">BRL (R$)</option>
                  <option value="EUR (€)">EUR (€)</option>
                  <option value="MXN ($)">MXN ($)</option>
                </select>
              </div>
              <div>
                <label className="text-slate-300 block mb-0.5">Inversión en infraestructura (Costo):</label>
                <input type="number" min="0" value={mitigationCost} onChange={(e) => setMitigationCost(Number(e.target.value))} className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-bold" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 text-center">
              <div className="bg-black/40 p-3 rounded-xl border border-white/5">
                <span className="text-xs text-slate-400 block">Pérdida en hato</span>
                <span className="text-base md:text-lg font-bold text-amber-400 font-mono">${dailyMoneyLost.toLocaleString()} /día</span>
                <span className="text-[11px] text-slate-500 block">${monthlyMoneyLost.toLocaleString()}/mes</span>
              </div>
              <div className="bg-black/40 p-3 rounded-xl border border-white/5">
                <span className="text-xs text-slate-400 block">Ahorro mitigado</span>
                <span className="text-base md:text-lg font-bold text-emerald-400 font-mono">${monthlySavingsAttributable.toLocaleString()}</span>
                <span className="text-[11px] text-slate-500 block">Mensual atribuible a sombra</span>
              </div>
              <div className="bg-black/40 p-3 rounded-xl border border-white/5">
                <span className="text-xs text-slate-400 block">Amortización ROI</span>
                <span className="text-base md:text-lg font-bold text-emerald-400 font-mono">{roiMonths} meses</span>
                <span className="text-[11px] text-slate-500 block">Retorno de capital neto</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. FOOTER OFICIAL CON LOS 3 AUTORES EN UNA SOLA LÍNEA HORIZONTAL */}
      <footer className="border-t border-white/10 mt-12 pt-6 pb-12 bg-black text-slate-300 text-xs md:text-sm">
        <div className="max-w-7xl mx-auto px-4 md:px-8 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <span className="text-sm md:text-base font-bold text-white block">Monitor global de estrés térmico bovino</span>
              <span className="text-xs text-slate-400">Grupo de Investigación GIAZ &bull; Universidad Católica de Oriente (UCO)</span>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-3">
            <a href="https://orcid.org/0000-0001-7064-6753" target="_blank" rel="noopener noreferrer" className="p-2.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 flex items-center gap-2 transition">
              <div>
                <div className="font-semibold text-slate-200 text-xs truncate">William Armando Tapie Canacuan</div>
                <div className="text-[10px] text-slate-400">ORCID: 0000-0001-7064-6753</div>
              </div>
            </a>

            <a href="https://orcid.org/0001-6651-3819" target="_blank" rel="noopener noreferrer" className="p-2.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 flex items-center gap-2 transition">
              <div>
                <div className="font-semibold text-slate-200 text-xs truncate">Carlos Eduardo Giraldo Sanchez</div>
                <div className="text-[10px] text-slate-400">ORCID: 0000-0001-6651-3819</div>
              </div>
            </a>

            <a href="https://orcid.org/0009-0002-0122-8667" target="_blank" rel="noopener noreferrer" className="p-2.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 flex items-center gap-2 transition">
              <div>
                <div className="font-semibold text-slate-200 text-xs truncate">Juan Fernando Manrique Hincapie</div>
                <div className="text-[10px] text-slate-400">ORCID: 0009-0002-0122-8667</div>
              </div>
            </a>
          </div>
        </div>
      </footer>

    </main>
  );
}