import { providerRead } from './provider-http.js';

const daily = 86400000;
const headers = () => ({ 'User-Agent': process.env.SEC_USER_AGENT || 'APEX localhost financial research', Accept: 'application/json' });
const concepts = {
  Income: {
    Revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'],
    'Cost of revenue': ['CostOfRevenue', 'CostOfGoodsAndServicesSold'],
    'Gross profit': ['GrossProfit'],
    'Operating income': ['OperatingIncomeLoss'],
    'Net income': ['NetIncomeLoss', 'ProfitLoss'],
    'Diluted EPS': ['EarningsPerShareDiluted'],
  },
  Balance: {
    Assets: ['Assets'], Cash: ['CashAndCashEquivalentsAtCarryingValue'], 'Current assets': ['AssetsCurrent'],
    Liabilities: ['Liabilities'], 'Long-term debt': ['LongTermDebtNoncurrent', 'LongTermDebt'],
    'Shareholders’ equity': ['StockholdersEquity'],
  },
  'Cash flow': {
    Operating: ['NetCashProvidedByUsedInOperatingActivities'], Investing: ['NetCashProvidedByUsedInInvestingActivities'],
    Financing: ['NetCashProvidedByUsedInFinancingActivities'], 'Capital expenditure': ['PaymentsToAcquirePropertyPlantAndEquipment'],
  },
};

export function statements(facts, cik, period) {
  const annual = period === 'annual';
  return Object.entries(concepts).map(([name, metrics]) => ({
    name,
    metrics: Object.entries(metrics).map(([label, tags]) => {
      const byEnd = new Map();
      for (const tag of tags) {
        const unit = label === 'Diluted EPS' ? 'USD/shares' : 'USD';
        for (const fact of facts[tag]?.units?.[unit] ?? []) {
          if (!['10-K', '10-Q', '10-K/A', '10-Q/A'].includes(fact.form) || !Number.isFinite(fact.val) || !fact.end || !fact.filed) continue;
          const duration = fact.start ? (Date.parse(fact.end) - Date.parse(fact.start)) / daily : null;
          if (name === 'Balance') {
            if (fact.start || (annual ? !fact.form.startsWith('10-K') : !fact.form.startsWith('10-Q'))) continue;
          } else if (!(annual ? duration >= 330 && duration <= 390 : duration >= 70 && duration <= 115)) continue;
          const current = byEnd.get(fact.end);
          if (current && current.filed >= fact.filed) continue;
          byEnd.set(fact.end, {
            start: fact.start, end: fact.end, filed: fact.filed, value: fact.val, form: fact.form, unit, concept: tag,
            filing: /^\d{10}-\d{2}-\d{6}$/.test(fact.accn ?? '')
              ? 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + fact.accn.replaceAll('-', '') + '/' + fact.accn + '-index.htm'
              : null,
          });
        }
      }
      return { label, points: [...byEnd.values()].sort((a, b) => b.end.localeCompare(a.end)).slice(0, 8) };
    }),
  }));
}

async function resolveCompany(symbol) {
  const search = new URL('https://efts.sec.gov/LATEST/search-index');
  search.search = new URLSearchParams({ q: symbol, forms: '10-K,10-Q,20-F', from: '0', size: '60' });
  const results = await providerRead('SEC EDGAR', search, { headers: headers(), ttl: daily, perMinute: 30 });
  const identifiers = new Set();
  for (const { _source: source } of results.hits?.hits ?? []) {
    source.display_names?.forEach((name, index) => {
      if (name.toUpperCase().includes('(' + symbol + ')')) {
        const cik = /CIK (\d{1,10})\)/.exec(name)?.[1] ?? source.ciks?.[index];
        if (/^\d{1,10}$/.test(cik ?? '')) identifiers.add(cik.padStart(10, '0'));
      }
    });
  }
  for (const cik of [...identifiers].slice(0, 3)) {
    const profile = await providerRead('SEC EDGAR', new URL('https://data.sec.gov/submissions/CIK' + cik + '.json'), { headers: headers(), ttl: daily, perMinute: 30 });
    if (profile.tickers?.includes(symbol)) return { cik, profile };
  }
  return null;
}

export async function companyResearch(symbol, period) {
  const result = await resolveCompany(symbol);
  if (!result) return null;
  const { cik, profile } = result;
  const data = await providerRead('SEC EDGAR', new URL('https://data.sec.gov/api/xbrl/companyfacts/CIK' + cik + '.json'), { headers: headers(), ttl: daily, perMinute: 30 });
  return {
    provider: 'SEC EDGAR', cik, symbol, name: profile.name, industry: profile.sicDescription,
    category: profile.category, exchanges: profile.exchanges, fiscalYearEnd: profile.fiscalYearEnd,
    source: 'https://www.sec.gov/edgar/browse/?CIK=' + Number(cik),
    period, statements: statements(data.facts?.['us-gaap'] ?? {}, cik, period),
  };
}
