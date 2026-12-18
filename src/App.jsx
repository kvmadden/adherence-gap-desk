import React, { useEffect, useState } from 'react';
import { ChartTooltips } from './ui/ChartValues.jsx';
import PaymentReview from './ui/PaymentReview.jsx';
import NextShift from './ui/NextShift.jsx';
import Plan from './ui/Plan.jsx';
import SaveList from './ui/SaveList.jsx';
import Safety from './ui/Safety.jsx';
import Formulary from './ui/Formulary.jsx';
import { featuredPickup, PickupEncounter, PICKUP_HREF } from './ui/FeaturedPickup.jsx';
import { retainTabEntry, startShowcase } from './ui/pickup-entry.js';
import { isShowcase } from './ui/showcase.js';
import Pilot from './ui/Pilot.jsx';
import Pharmacy, { PharmacyPilotLink } from './ui/Pharmacy.jsx';
import AboutCard from './ui/AboutCard.jsx';

const TABS = [
  { key: 'plan', label: 'Plan', short: 'Plan' },
  { key: 'list', label: 'Call list', short: 'Calls' },
  { key: 'safety', label: 'Safety faxes', short: 'Faxes' },
  { key: 'formulary', label: 'January changes', short: 'January' },
  { key: 'pharmacy', label: 'Pharmacy', short: 'Store' },
];

function readHash() {
  const [tab, q] = window.location.hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(q || '');
  return { tab: tab || 'plan', params };
}

const SHOWCASE = isShowcase(window.location.search);

function initialRoute() {
  // The showcase starts on Thomas's pickup. After that the hash routes as usual.
  if (SHOWCASE) startShowcase(window.location.hash || PICKUP_HREF);
  return readHash();
}

export default function App() {
  const [data, setData] = useState(null);
  const [loadIssue, setLoadIssue] = useState('');
  const [route, setRoute] = useState(initialRoute);
  const { tab, params } = route;
  const pickup = featuredPickup(data?.pharmacy);
  const openPickup = tab === 'pharmacy' && pickup && params.get('pickup') === pickup.id;
  const shift = openPickup && params.get('section') === 'shift';
  const showcase = SHOWCASE && openPickup && !shift;
  const reviewing = tab === 'plan' && params.get('section') === 'verification';
  const viewTitle = shift ? 'Thomas’s next shift' : reviewing ? 'Pickup payment review' : openPickup ? `${pickup.name}’s pickup` : tab === 'pharmacy' && params.get('section') === 'pilot' ? 'Pickup pilot'
    : tab === 'pilot' || tab === 'proof' ? 'Call pilot' : TABS.find(item => item.key === tab)?.label;
  useEffect(() => {
    document.title = viewTitle ? `Adherence Gap Check · ${viewTitle}` : 'Adherence Gap Check';
  }, [viewTitle]);
  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}data/desk.json`);
        if (!response.ok) throw new Error();
        const desk = await response.json();
        if (!mounted) return;
        try { await retainTabEntry(desk.plan, featuredPickup(desk.pharmacy)); }
        catch { if (mounted) setLoadIssue('An older pickup note could not be retained for another visit. Keep its original tab open and allow browser storage.'); }
        if (mounted) setData(desk);
      } catch { if (mounted) setLoadIssue('The fictional desk could not open. Reload to try again.'); }
    }
    load();
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    return () => { mounted = false; window.removeEventListener('hashchange', on); };
  }, []);
  const go = (tab, params) => {
    const q = params ? `?${new URLSearchParams(params)}` : '';
    window.location.hash = `/${tab}${q}`;
    window.scrollTo(0, 0);
  };
  if (!data) return <div className="loading">{loadIssue || 'Opening the desk'}</div>;
  return (
    <ChartTooltips><div className={openPickup && !shift ? (showcase ? 'app pickup-focus showcase' : 'app pickup-focus') : 'app'}>
      <header className="top">
        <a className="brand" href="#/plan" aria-label="Adherence Gap Check home">
          <img src={`${import.meta.env.BASE_URL}star.svg`} alt="" width="28" height="28" />
          <span>Adherence Gap Check</span>
          <span className="brandsub">Fictional plan</span>
        </a>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <a key={t.key} href={`#/${t.key}`} className={tab === t.key || ((tab === 'pilot' || tab === 'proof') && t.key === 'plan') ? 'tab on' : 'tab'} aria-current={tab === t.key ? 'page' : undefined}><span className="long">{t.label}</span><span className="short">{t.short}</span></a>
          ))}
        </nav>
        <AboutCard />
      </header>
      <main>
        {loadIssue && <p role="alert">{loadIssue}</p>}
        {tab === 'plan' && (reviewing
          ? <PaymentReview data={data} pickup={pickup} selectedId={params.get('gap')} />
          : <Plan data={data} go={go} pickup={pickup} />)}
        {tab === 'list' && <SaveList data={data} params={params} go={go} />}
        {tab === 'safety' && <Safety data={data} params={params} />}
        {tab === 'formulary' && <Formulary data={data} params={params} />}
        {tab === 'pharmacy' && (shift
          ? <NextShift pickup={pickup} plan={data.plan} history={data.members[pickup.id].measures.find(item => item.drug === pickup.drug)} />
          : openPickup
          ? <PickupEncounter row={pickup} member={data.members[pickup.id]} store={data.pharmacy.store} plan={data.plan} showcase={showcase} />
          : <Pharmacy data={data} pickup={pickup} section={params.get('section')} />)}
        {(tab === 'pilot' || tab === 'proof') && <Pilot data={data} />}
      </main>
      <footer className="foot">
        <div className="foot-inner">
          <div className="foot-credit">
            <p className="credit-line">Independent portfolio work by Kevin Madden.</p>
            <p>Not affiliated with or sponsored by any employer. Built on personal time and equipment, using only public or synthetic data.</p>
          </div>
          <div className="foot-reference">
            <p>Measure rules, cut points and real plan scores from the <a href={data.market?.source?.page}>CMS 2027 Star Ratings tables</a>.</p>
            {tab === 'pharmacy' ? <PharmacyPilotLink /> : <a href="#/pilot">See the pilot design</a>}
          </div>
        </div>
      </footer>
    </div></ChartTooltips>
  );
}
