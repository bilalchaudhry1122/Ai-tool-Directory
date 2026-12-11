#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STACKS_DIR = path.resolve(DATA_DIR, 'stacks');

const CSV_CONFIG = {
  style: {
    file: "styles.csv",
    searchCols: ["Style ID", "Style Category", "Aliases", "Keywords", "Best For", "Type", "AI Prompt Keywords"],
    outputCols: ["Style ID", "Style Category", "Aliases", "Status", "Preferred Mode", "Type", "Keywords", "Primary Colors", "Effects & Animation", "Best For", "Light Mode ✓", "Dark Mode ✓", "Performance", "Accessibility", "Framework Compatibility", "Complexity", "AI Prompt Keywords", "CSS/Technical Keywords", "Implementation Checklist", "Design System Variables"]
  },
  color: {
    file: "colors.csv",
    searchCols: ["Product Type", "Notes"],
    outputCols: ["Product Type", "Primary", "On Primary", "Secondary", "On Secondary", "Accent", "On Accent", "Background", "Foreground", "Card", "Card Foreground", "Muted", "Muted Foreground", "Border", "Destructive", "On Destructive", "Ring", "Notes"]
  },
  chart: {
    file: "charts.csv",
    searchCols: ["Data Type", "Keywords", "Best Chart Type", "When to Use", "When NOT to Use", "Accessibility Notes"],
    outputCols: ["Data Type", "Keywords", "Best Chart Type", "Secondary Options", "When to Use", "When NOT to Use", "Data Volume Threshold", "Color Guidance", "Accessibility Grade", "Accessibility Risk", "Accessibility Notes", "Library Recommendation"]
  },
  landing: {
    file: "landing.csv",
    searchCols: ["Pattern ID", "Pattern Name", "Aliases", "Keywords", "Conversion Optimization", "Section Order"],
    outputCols: ["Pattern ID", "Pattern Name", "Aliases", "Keywords", "Section Order", "Primary CTA Placement", "Color Strategy", "Conversion Optimization"]
  },
  product: {
    file: "products.csv",
    searchCols: ["Product Type", "Keywords", "Primary Style Recommendation", "Key Considerations"],
    outputCols: ["Product Type", "Keywords", "Primary Style Recommendation", "Secondary Styles", "Landing Page Pattern", "Dashboard Style (if applicable)", "Color Palette Focus"]
  },
  ux: {
    file: "ux-guidelines.csv",
    searchCols: ["Category", "Issue", "Description", "Platform"],
    outputCols: ["Category", "Issue", "Platform", "Description", "Do", "Don't", "Code Example Good", "Code Example Bad", "Severity"]
  },
  typography: {
    file: "typography.csv",
    searchCols: ["Font Pairing Name", "Category", "Mood/Style Keywords", "Best For", "Heading Font", "Body Font"],
    outputCols: ["Font Pairing Name", "Category", "Heading Font", "Body Font", "Mood/Style Keywords", "Best For", "Google Fonts URL", "CSS Import", "Tailwind Config", "Notes"]
  },
  icons: {
    file: "icons.csv",
    searchCols: ["Category", "Icon Name", "Keywords", "Best For", "Library"],
    outputCols: ["Category", "Icon Name", "Keywords", "Library", "Import Code", "Usage", "Best For", "Style", "Semantic Role"]
  },
  gsap: {
    file: "motion.csv",
    searchCols: ["Category", "Intensity Tier", "Keywords", "Trigger"],
    outputCols: ["Category", "Intensity Tier", "Trigger", "Code Snippet", "Description"]
  },
  react: {
    file: "react-performance.csv",
    searchCols: ["Area", "Issue", "Keywords"],
    outputCols: ["Area", "Issue", "Impact", "Recommendation", "Code Example"]
  },
  web: {
    file: "app-interface.csv",
    searchCols: ["Component", "Keywords", "Pattern"],
    outputCols: ["Component", "Pattern", "Best Practices", "Do", "Don't"]
  }
};

function parseCSV(text) {
  const lines = [];
  let row = [];
  let current = '';
  let insideQuote = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (insideQuote && next === '"') {
        current += '"';
        i++;
      } else {
        insideQuote = !insideQuote;
      }
    } else if (char === ',' && !insideQuote) {
      row.push(current.trim());
      current = '';
    } else if ((char === '\r' || char === '\n') && !insideQuote) {
      if (char === '\r' && next === '\n') i++;
      row.push(current.trim());
      if (row.some(cell => cell.length > 0)) lines.push(row);
      row = [];
      current = '';
    } else {
      current += char;
    }
  }
  if (current || row.length > 0) {
    row.push(current.trim());
    if (row.some(cell => cell.length > 0)) lines.push(row);
  }

  if (lines.length === 0) return [];
  const headers = lines[0];
  return lines.slice(1).map(line => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = line[idx] ?? '';
    });
    return obj;
  });
}

function tokenize(text) {
  return (text || '').toLowerCase().replace(/[^a-z0-9_-]/g, ' ').split(/\s+/).filter(Boolean);
}

function scoreBM25(queryTokens, docTokens, avgDocLength, totalDocs, docFrequencies) {
  const k1 = 1.5;
  const b = 0.75;
  const docLen = docTokens.length;
  let score = 0;

  const termCounts = {};
  for (const t of docTokens) {
    termCounts[t] = (termCounts[t] || 0) + 1;
  }

  for (const q of queryTokens) {
    const tf = termCounts[q] || 0;
    if (tf === 0) continue;
    const df = docFrequencies[q] || 1;
    const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
    const termScore = idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (docLen / (avgDocLength || 1))));
    score += termScore;
  }
  return score;
}

function searchDomain(query, domainKey, maxResults = 3) {
  const config = CSV_CONFIG[domainKey];
  if (!config) return { error: `Unknown domain: ${domainKey}` };

  const filePath = path.join(DATA_DIR, config.file);
  if (!fs.existsSync(filePath)) return { error: `File not found: ${filePath}` };

  const content = fs.readFileSync(filePath, 'utf-8');
  const rows = parseCSV(content);
  const queryTokens = tokenize(query);

  const docsTokens = rows.map(row => {
    const searchStr = config.searchCols.map(col => row[col] || '').join(' ');
    return tokenize(searchStr);
  });

  const totalDocs = docsTokens.length;
  const avgDocLength = docsTokens.reduce((acc, t) => acc + t.length, 0) / (totalDocs || 1);
  const docFrequencies = {};

  for (const q of queryTokens) {
    let count = 0;
    for (const dt of docsTokens) {
      if (dt.includes(q)) count++;
    }
    docFrequencies[q] = count;
  }

  const scored = rows.map((row, idx) => {
    const score = scoreBM25(queryTokens, docsTokens[idx], avgDocLength, totalDocs, docFrequencies);
    return { row, score };
  }).filter(item => item.score > 0);

  scored.sort((a, b) => b.score - a.score);
  const topResults = scored.slice(0, maxResults).map(item => {
    const filtered = {};
    for (const col of config.outputCols) {
      if (item.row[col] !== undefined) filtered[col] = item.row[col];
    }
    return filtered;
  });

  return {
    query,
    domain: domainKey,
    file: config.file,
    count: topResults.length,
    results: topResults
  };
}

function searchStack(query, stackName) {
  const filePath = path.join(STACKS_DIR, `${stackName}.md`);
  if (!fs.existsSync(filePath)) {
    return { error: `Stack doc not found for: ${stackName}` };
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  return {
    stack: stackName,
    query,
    file: `${stackName}.md`,
    count: 1,
    results: [{ Content: content.slice(0, 4000) }]
  };
}

function main() {
  const args = process.argv.slice(2);
  let query = '';
  let domain = 'style';
  let stack = '';
  let maxResults = 3;
  let jsonOutput = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--domain' || arg === '-d') {
      domain = args[++i];
    } else if (arg === '--stack' || arg === '-s') {
      stack = args[++i];
    } else if (arg === '--max-results' || arg === '-n') {
      maxResults = parseInt(args[++i], 10) || 3;
    } else if (arg === '--json') {
      jsonOutput = true;
    } else if (!arg.startsWith('-') && !query) {
      query = arg;
    }
  }

  if (!query && !stack) {
    console.log("Usage: node search.mjs \"<query>\" [--domain <domain>] [--stack <stack>] [--max-results 3] [--json]");
    console.log("Domains:", Object.keys(CSV_CONFIG).join(', '));
    process.exit(0);
  }

  const result = stack ? searchStack(query, stack) : searchDomain(query, domain, maxResults);

  if (jsonOutput) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (result.error) {
    console.error(`Error: ${result.error}`);
    process.exit(1);
  }

  console.log(`\n## UI/UX Pro Max Search Results`);
  console.log(`**Domain:** ${result.domain || result.stack} | **Query:** "${result.query}"`);
  console.log(`**Source:** ${result.file} | **Found:** ${result.count} results\n`);

  if (result.count === 0) {
    console.log("No exact matches found. Try broader keywords or different domain.");
    return;
  }

  result.results.forEach((r, idx) => {
    console.log(`### Result ${idx + 1}`);
    for (const [k, v] of Object.entries(r)) {
      const valStr = String(v);
      const displayVal = valStr.length > 280 ? valStr.slice(0, 280) + '...' : valStr;
      console.log(`- **${k}:** ${displayVal}`);
    }
    console.log('');
  });
}

main();

