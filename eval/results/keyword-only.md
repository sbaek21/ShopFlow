# Search evaluation

- Catalog: 508 products, 74 labeled queries
- Embedding model: (none, keyword only)
- Metrics @10: nDCG (graded 0/1/2), MRR (first exact match), P (precision over exact matches)

| Slice | n | keyword nDCG | keyword MRR | keyword P |
|---|---|---|---|---|
| **all** | 74 | 0.800 | 0.830 | 0.793 |
| **exact** | 20 | 0.981 | 1.000 | 0.985 |
| **attribute** | 15 | 0.951 | 1.000 | 0.959 |
| **paraphrase** | 25 | 0.773 | 0.818 | 0.745 |
| **typo** | 6 | 1.000 | 1.000 | 1.000 |
| **korean** | 8 | 0.000 | 0.000 | 0.000 |

## Retrieval latency (ranking only, excludes query embedding)

- keyword: p50 0.08 ms, p95 2.97 ms

## Hardest queries for keyword (nDCG < 0.5)

- `something to keep my coffee hot all day` (paraphrase): nDCG 0.333; top-3: Kettlo Programmable Coffee Maker K142; Mixmaster Programmable Coffee Maker M475; Kettlo Barista Coffee Maker K434
- `type quietly at night without waking my roommate` (paraphrase): nDCG 0.227; top-3: Lumen Silent-Click Mouse L457; Lumen Silent-Click Mouse L890; Corevia Silent-Click Mouse C862
- `record a podcast at home` (paraphrase): nDCG 0.000; top-3: Glimmer Outdoor Smart Plug G794; Homio Outdoor Wi-Fi Outlet H988; Nestora Energy-Monitoring Smart Plug N423
- `clean the floors while I'm at work` (paraphrase): nDCG 0.386; top-3: Ergonest Vegan Leather Desk Mat E184; Brightly Vegan Leather Desk Mat B394; Brightly Vegan Leather Desk Mat B124
- `back up all my photos` (paraphrase): nDCG 0.000; top-3: Brightly High-Back Mesh Office Chair B127; Deskwise Mesh High-Back Office Chair D170; Workform High-Back Mesh Ergonomic Chair W190
- `connect my laptop to a big screen and wired internet` (paraphrase): nDCG 0.467; top-3: Corevia HDMI Ethernet USB-C Hub C737; Laptop Stand; Lumen Ethernet Docking Station L494
- `carry my laptop to class` (paraphrase): nDCG 0.446; top-3: Transit Co 16" Laptop Carry-On Laptop Backpack T958; Packwell 16" Laptop Carry-On Backpack P721; Packwell Carry-On Laptop Backpack P510
- `무선 마우스` (korean): nDCG 0.000; top-3: (no results)
- `기계식 키보드` (korean): nDCG 0.000; top-3: (no results)
- `노이즈 캔슬링 헤드폰` (korean): nDCG 0.000; top-3: (no results)
- `허리 아플 때 좋은 의자` (korean): nDCG 0.000; top-3: (no results)
- `커피를 오래 따뜻하게 보관` (korean): nDCG 0.000; top-3: (no results)
- `여행용 보조배터리` (korean): nDCG 0.000; top-3: (no results)
- `로봇 청소기` (korean): nDCG 0.000; top-3: (no results)
- `요가 매트` (korean): nDCG 0.000; top-3: (no results)
