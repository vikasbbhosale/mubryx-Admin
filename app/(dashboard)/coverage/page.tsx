"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  MapPin,
  Search,
  Plus,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Building2,
  ChevronRight,
  Info,
  Trash2,
  X,
} from 'lucide-react';

interface CityItem {
  id: string;
  name: string;
  slug: string;
  state: string;
  country: string;
  directoryStatus: 'ACTIVE' | 'PAUSED' | 'INACTIVE';
  publishedRuleStatus: 'ENABLED' | 'PAUSED' | 'DISABLED';
  isOperational: boolean;
  enabledPinCount: number;
  totalPinCount: number;
}

interface PinItem {
  postalCode: string;
  postalDistrict: string | null;
  localityLabels: string[];
  ruleStatus: 'ENABLED' | 'PAUSED' | 'DISABLED';
  leadTimeHours: number;
  notes: string | null;
}

export default function CoverageManagementPage() {
  const [channel, setChannel] = useState<'RETAIL' | 'D2C'>('RETAIL');
  const [cities, setCities] = useState<CityItem[]>([]);
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [pins, setPins] = useState<PinItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pinsLoading, setPinsLoading] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const [pinSearch, setPinSearch] = useState('');

  // Modals state
  const [isAddCityOpen, setIsAddCityOpen] = useState(false);
  const [newCityName, setNewCityName] = useState('');
  const [newCityState, setNewCityState] = useState('');
  const [newCityAutoAvail, setNewCityAutoAvail] = useState(true);
  const [citySubmitting, setCitySubmitting] = useState(false);

  const [isAddPinOpen, setIsAddPinOpen] = useState(false);
  const [newPinCode, setNewPinCode] = useState('');
  const [newPinDistrict, setNewPinDistrict] = useState('');
  const [newPinLocalities, setNewPinLocalities] = useState('');
  const [newPinAutoAvail, setNewPinAutoAvail] = useState(true);
  const [pinSubmitting, setPinSubmitting] = useState(false);

  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkPinsText, setBulkPinsText] = useState('');
  const [bulkAutoAvail, setBulkAutoAvail] = useState(true);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  // Helper to safely unwrap NestJS API envelopes { success: true, data: ... }
  const unwrapData = (resJson: any) => {
    if (resJson && typeof resJson === 'object' && 'data' in resJson) {
      return resJson.data;
    }
    return resJson;
  };

  // Load cities directory
  const fetchCoverageData = useCallback(async () => {
    setLoading(true);
    try {
      const citiesRes = await fetch(`/api/coverage/cities?channel=${channel}`);
      if (citiesRes.ok) {
        const raw = await citiesRes.json();
        const data = unwrapData(raw);
        const items: CityItem[] = Array.isArray(data) ? data : [];
        setCities(items);
        if (items.length > 0) {
          setSelectedCityId((prev) => (prev && items.some((c) => c.id === prev) ? prev : items[0].id));
        } else {
          setSelectedCityId(null);
        }
      }
    } catch (err) {
      console.error('Error fetching coverage data:', err);
      showNotification('error', 'Failed to load coverage directory.');
    } finally {
      setLoading(false);
    }
  }, [channel]);

  useEffect(() => {
    fetchCoverageData();
  }, [fetchCoverageData]);

  // Load PINs for selected city
  const fetchCityPins = useCallback(async (cityId: string) => {
    setPinsLoading(true);
    try {
      const res = await fetch(`/api/coverage/cities/${cityId}/pins?channel=${channel}`);
      if (res.ok) {
        const raw = await res.json();
        const data = unwrapData(raw);
        setPins(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching PINs:', err);
    } finally {
      setPinsLoading(false);
    }
  }, [channel]);

  useEffect(() => {
    if (selectedCityId) {
      fetchCityPins(selectedCityId);
    } else {
      setPins([]);
    }
  }, [selectedCityId, fetchCityPins]);

  // Add New City (No lat/long required)
  const handleAddCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCityName.trim() || !newCityState.trim()) {
      showNotification('error', 'City name and state are required.');
      return;
    }
    setCitySubmitting(true);
    try {
      const res = await fetch('/api/coverage/cities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCityName.trim(),
          state: newCityState.trim(),
          autoAvail: newCityAutoAvail,
          channel,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to create city');
      }

      const raw = await res.json();
      const created = unwrapData(raw);
      showNotification('success', `City "${created.name}" created successfully.`);
      setIsAddCityOpen(false);
      setNewCityName('');
      setNewCityState('');
      await fetchCoverageData();
      if (created.id) setSelectedCityId(created.id);
    } catch (err: any) {
      showNotification('error', err.message || 'Failed to create city.');
    } finally {
      setCitySubmitting(false);
    }
  };

  // Remove City
  const handleRemoveCity = async (city: CityItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const confirmMsg = `Are you sure you want to remove and deactivate "${city.name}" from coverage? This will disable all ${city.totalPinCount} PINs for ${channel} customers.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await fetch(`/api/coverage/cities/${city.id}?channel=${channel}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to remove city');
      }
      showNotification('success', `City "${city.name}" removed from coverage.`);
      await fetchCoverageData();
    } catch (err: any) {
      showNotification('error', err.message || 'Failed to remove city.');
    }
  };

  // Toggle City Status
  const handleToggleCityStatus = async (city: CityItem) => {
    const nextStatus = city.publishedRuleStatus === 'ENABLED' ? 'PAUSED' : 'ENABLED';
    const confirmMsg =
      nextStatus === 'PAUSED'
        ? `Are you sure you want to pause ${city.name}? This will immediately disable ALL child PINs in ${city.name} for ${channel} bookings.`
        : `Resume ${city.name}? This will restore its published enabled PINs.`;

    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await fetch(`/api/coverage/cities/${city.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          channel,
          reason: `Admin toggle ${nextStatus.toLowerCase()}`,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to update city status');
      }

      showNotification('success', `City ${city.name} status updated to ${nextStatus}.`);
      await fetchCoverageData();
      if (selectedCityId === city.id) {
        await fetchCityPins(city.id);
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Operation failed.');
    }
  };

  // Add Single PIN & Avail
  const handleAddSinglePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCityId) {
      showNotification('error', 'Please select a city first.');
      return;
    }
    const cleanPin = newPinCode.replace(/\D/g, '').trim();
    if (cleanPin.length !== 6) {
      showNotification('error', 'Please provide a valid 6-digit Indian PIN code.');
      return;
    }

    setPinSubmitting(true);
    try {
      const localities = newPinLocalities
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/coverage/pins/avail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postalCode: cleanPin,
          cityId: selectedCityId,
          localityLabels: localities,
          postalDistrict: newPinDistrict.trim() || undefined,
          channel,
          availImmediately: newPinAutoAvail,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to add PIN');
      }

      showNotification('success', `PIN ${cleanPin} added and ${newPinAutoAvail ? 'enabled' : 'saved'}.`);
      setIsAddPinOpen(false);
      setNewPinCode('');
      setNewPinDistrict('');
      setNewPinLocalities('');
      await fetchCityPins(selectedCityId);
      await fetchCoverageData();
    } catch (err: any) {
      showNotification('error', err.message || 'Failed to add PIN.');
    } finally {
      setPinSubmitting(false);
    }
  };

  // Toggle PIN Status
  const handleTogglePinStatus = async (pin: PinItem) => {
    const nextStatus = pin.ruleStatus === 'ENABLED' ? 'PAUSED' : 'ENABLED';
    try {
      const res = await fetch(`/api/coverage/pins/${pin.postalCode}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          channel,
          reason: `Admin toggle pin ${pin.postalCode}`,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to update PIN status');
      }

      showNotification('success', `PIN ${pin.postalCode} updated to ${nextStatus}.`);
      if (selectedCityId) {
        await fetchCityPins(selectedCityId);
      }
      await fetchCoverageData();
    } catch (err: any) {
      showNotification('error', err.message || 'Operation failed.');
    }
  };

  // Remove PIN Rule
  const handleRemovePin = async (pin: PinItem) => {
    const confirmMsg = `Remove PIN ${pin.postalCode} from coverage? Customers will no longer be able to book in this PIN.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await fetch(`/api/coverage/pins/${pin.postalCode}?channel=${channel}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to remove PIN');
      }
      showNotification('success', `PIN ${pin.postalCode} removed from coverage.`);
      if (selectedCityId) {
        await fetchCityPins(selectedCityId);
      }
      await fetchCoverageData();
    } catch (err: any) {
      showNotification('error', err.message || 'Failed to remove PIN.');
    }
  };

  // Bulk Import PINs
  const handleBulkImport = async () => {
    if (!selectedCityId || !bulkPinsText.trim()) return;
    setBulkSubmitting(true);
    try {
      const pinCodes = bulkPinsText
        .split(/[\n,;\s]+/)
        .map((p) => p.replace(/\D/g, '').trim())
        .filter((p) => p.length === 6);

      if (pinCodes.length === 0) {
        showNotification('error', 'Please provide valid 6-digit PIN numbers.');
        setBulkSubmitting(false);
        return;
      }

      // First register postal records
      const payload = {
        cityId: selectedCityId,
        pins: pinCodes.map((p) => ({
          postalCode: p,
          localityLabels: [],
        })),
      };

      const res = await fetch('/api/coverage/pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error('Failed to register postal PINs.');
      }

      // If auto avail, enable each
      if (bulkAutoAvail) {
        for (const p of pinCodes) {
          await fetch(`/api/coverage/pins/${p}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: 'ENABLED',
              channel,
              reason: 'Bulk import auto-avail',
            }),
          });
        }
      }

      showNotification(
        'success',
        `Successfully registered and ${bulkAutoAvail ? 'availed' : 'saved'} ${pinCodes.length} PINs.`,
      );
      setIsBulkModalOpen(false);
      setBulkPinsText('');
      if (selectedCityId) {
        await fetchCityPins(selectedCityId);
      }
      await fetchCoverageData();
    } catch (err: any) {
      showNotification('error', err.message || 'Bulk import failed.');
    } finally {
      setBulkSubmitting(false);
    }
  };

  // Filtered lists
  const filteredCities = useMemo(() => {
    const q = citySearch.toLowerCase().trim();
    if (!q) return cities;
    return cities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q),
    );
  }, [cities, citySearch]);

  const selectedCity = useMemo(
    () => cities.find((c) => c.id === selectedCityId) || null,
    [cities, selectedCityId],
  );

  const filteredPins = useMemo(() => {
    const q = pinSearch.toLowerCase().trim();
    if (!q) return pins;
    return pins.filter(
      (p) =>
        p.postalCode.includes(q) ||
        (p.postalDistrict && p.postalDistrict.toLowerCase().includes(q)) ||
        (p.localityLabels && p.localityLabels.some((l) => l.toLowerCase().includes(q))),
    );
  }, [pins, pinSearch]);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-xl border text-sm font-medium transition-all ${
            notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/90 dark:text-emerald-200 dark:border-emerald-700'
              : 'bg-rose-50 text-rose-900 border-rose-300 dark:bg-rose-950/90 dark:text-rose-200 dark:border-rose-700'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                Service Coverage & PIN Rules
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Authoritative multi-city directory & 6-digit Indian PIN code boundary management
              </p>
            </div>
          </div>
        </div>

        {/* Channel Selector & Refresh */}
        <div className="flex items-center gap-3">
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs">
            <button
              onClick={() => setChannel('RETAIL')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                channel === 'RETAIL'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Retail Channel
            </button>
            <button
              onClick={() => setChannel('D2C')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                channel === 'D2C'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              D2C / OEM Channel
            </button>
          </div>

          <button
            onClick={() => {
              void fetchCoverageData();
              if (selectedCityId) void fetchCityPins(selectedCityId);
            }}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors shadow-xs"
            title="Refresh All"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Split View: Cities (Left) vs PINs (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Cities Directory */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col h-[740px]">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Cities Directory ({filteredCities.length})
                </h2>
              </div>
              <button
                onClick={() => setIsAddCityOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add City
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search city, state or slug..."
                value={citySearch}
                onChange={(e) => setCitySearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading cities directory...</div>
            ) : filteredCities.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                <p>No cities found matching filter.</p>
                <button
                  onClick={() => setIsAddCityOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-600 font-semibold text-xs border border-blue-200 hover:bg-blue-100"
                >
                  + Add First City
                </button>
              </div>
            ) : (
              filteredCities.map((city) => {
                const isSelected = city.id === selectedCityId;
                const isCityPaused = city.publishedRuleStatus === 'PAUSED';

                return (
                  <div
                    key={city.id}
                    onClick={() => setSelectedCityId(city.id)}
                    className={`p-3.5 flex items-center justify-between cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/40 border-l-4 border-blue-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="space-y-1 min-w-0 pr-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {city.name}
                        </span>
                        <span className="text-xs text-slate-400">({city.state})</span>
                        {isCityPaused ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            PAUSED
                          </span>
                        ) : city.isOperational ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            ACTIVE
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            INACTIVE
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">
                          {city.enabledPinCount} enabled PINs
                        </span>
                        <span>•</span>
                        <span>{city.totalPinCount} total</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => handleToggleCityStatus(city)}
                        className={`p-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          isCityPaused
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                        }`}
                        title={isCityPaused ? 'Resume City' : 'Pause City'}
                      >
                        {isCityPaused ? (
                          <PlayCircle className="w-4 h-4" />
                        ) : (
                          <PauseCircle className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        onClick={(e) => handleRemoveCity(city, e)}
                        className="p-1.5 rounded-lg text-xs font-medium border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900 transition-colors"
                        title="Delete/Remove City"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      <ChevronRight className={`w-4 h-4 ${isSelected ? 'text-blue-600' : 'text-slate-300'}`} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: PINs & Localities for Selected City */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col h-[740px]">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {selectedCity ? `${selectedCity.name} PIN Directory` : 'Select a City'}
                  </h2>
                  <span className="text-xs text-slate-400">({filteredPins.length} PINs)</span>
                </div>
                {selectedCity && selectedCity.publishedRuleStatus === 'PAUSED' && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1 font-medium mt-0.5">
                    <Info className="w-3.5 h-3.5" /> City paused: All child PINs temporarily overridden.
                  </p>
                )}
              </div>

              {selectedCity && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsAddPinOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add PIN
                  </button>
                  <button
                    onClick={() => setIsBulkModalOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold shadow-xs transition-colors"
                  >
                    Bulk Import
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Filter by 6-digit PIN, district, or locality name..."
                value={pinSearch}
                onChange={(e) => setPinSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {pinsLoading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading PINs for city...</div>
            ) : filteredPins.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                <p>No PINs found for this city.</p>
                {selectedCity && (
                  <button
                    onClick={() => setIsAddPinOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-600 font-semibold text-xs border border-blue-200 hover:bg-blue-100"
                  >
                    + Add First PIN Code
                  </button>
                )}
              </div>
            ) : (
              filteredPins.map((pin) => {
                const isEnabled = pin.ruleStatus === 'ENABLED';

                return (
                  <div key={pin.postalCode} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-base font-bold text-slate-900 dark:text-white px-2.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                            {pin.postalCode}
                          </span>
                          {pin.postalDistrict && (
                            <span className="text-xs text-slate-500 font-medium">
                              District: {pin.postalDistrict}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isEnabled
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {isEnabled ? 'ENABLED' : 'PAUSED'}
                          </span>
                        </div>

                        {/* Locality labels list */}
                        {pin.localityLabels && pin.localityLabels.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {pin.localityLabels.map((lbl, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-full text-[11px] bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-900/40"
                              >
                                {lbl}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleTogglePinStatus(pin)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                            isEnabled
                              ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                          }`}
                        >
                          {isEnabled ? 'Pause PIN' : 'Avail PIN'}
                        </button>

                        <button
                          onClick={() => handleRemovePin(pin)}
                          className="p-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900 transition-colors"
                          title="Remove PIN Rule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ── MODAL: ADD CITY (NO LAT/LONG REQUIRED) ───────────────────── */}
      {isAddCityOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Add New City to Directory
                </h3>
              </div>
              <button
                onClick={() => setIsAddCityOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCity} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  City Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mumbai, Pune, Bengaluru, Delhi, Ahmedabad"
                  value={newCityName}
                  onChange={(e) => setNewCityName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  State *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Maharashtra, Gujarat, Karnataka, Delhi"
                  value={newCityState}
                  onChange={(e) => setNewCityState(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="autoAvailCheck"
                  checked={newCityAutoAvail}
                  onChange={(e) => setNewCityAutoAvail(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded border-slate-300"
                />
                <label htmlFor="autoAvailCheck" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Avail & Enable this city immediately for all customers
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddCityOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={citySubmitting}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-colors shadow-xs"
                >
                  {citySubmitting ? 'Creating...' : 'Add City'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ADD SINGLE PIN ──────────────────────────────────── */}
      {isAddPinOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Add PIN to {selectedCity?.name}
                </h3>
              </div>
              <button
                onClick={() => setIsAddPinOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSinglePin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  6-Digit Postal PIN Code *
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="e.g. 400056"
                  value={newPinCode}
                  onChange={(e) => setNewPinCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full font-mono px-3.5 py-2.5 text-sm font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Enabling this PIN covers all areas, localities, and streets inside this 6-digit postal zone.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Postal District (Optional)
                </label>
                <input
                  type="text"
                  placeholder={selectedCity?.name || 'District name'}
                  value={newPinDistrict}
                  onChange={(e) => setNewPinDistrict(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Locality Labels (Comma-separated)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Bandra West, Pali Hill, Linking Road"
                  value={newPinLocalities}
                  onChange={(e) => setNewPinLocalities(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="pinAutoAvailCheck"
                  checked={newPinAutoAvail}
                  onChange={(e) => setNewPinAutoAvail(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded border-slate-300"
                />
                <label htmlFor="pinAutoAvailCheck" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Avail & Enable PIN immediately for {channel} bookings
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddPinOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pinSubmitting}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-colors shadow-xs"
                >
                  {pinSubmitting ? 'Saving...' : 'Add & Avail PIN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: BULK ADD PINS ──────────────────────────────────── */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Bulk Add PINs to {selectedCity?.name}
              </h3>
              <button
                onClick={() => setIsBulkModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Paste 6-digit Indian postal PIN codes separated by commas, spaces, or newlines.
            </p>

            <textarea
              rows={6}
              value={bulkPinsText}
              onChange={(e) => setBulkPinsText(e.target.value)}
              placeholder="e.g. 400050, 400051, 400052&#10;400053, 400054, 400055"
              className="w-full p-3 font-mono text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500/20"
            />

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="bulkAutoAvailCheck"
                checked={bulkAutoAvail}
                onChange={(e) => setBulkAutoAvail(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded border-slate-300"
              />
              <label htmlFor="bulkAutoAvailCheck" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Avail & Enable all valid PINs immediately for {channel} bookings
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkSubmitting}
                onClick={handleBulkImport}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-colors shadow-xs"
              >
                {bulkSubmitting ? 'Registering...' : 'Register PINs'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
