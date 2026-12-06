# Search evaluation

- Catalog: 508 products, 74 labeled queries
- Embedding model: Xenova/all-MiniLM-L6-v2
- Metrics @10: nDCG (graded 0/1/2), MRR (first exact match), P (precision over exact matches)

| Slice | n | keyword nDCG | keyword MRR | keyword P | semantic nDCG | semantic MRR | semantic P | hybrid nDCG | hybrid MRR | hybrid P |
|---|---|---|---|---|---|---|---|---|---|---|
| **all** | 74 | 0.800 | 0.830 | 0.793 | 0.817 | 0.869 | 0.801 | 0.826 | 0.858 | 0.818 |
| **exact** | 20 | 0.981 | 1.000 | 0.985 | 0.948 | 1.000 | 0.930 | 0.983 | 1.000 | 0.980 |
| **attribute** | 15 | 0.951 | 1.000 | 0.959 | 0.957 | 1.000 | 0.972 | 0.962 | 1.000 | 0.983 |
| **paraphrase** | 25 | 0.773 | 0.818 | 0.745 | 0.861 | 0.933 | 0.832 | 0.839 | 0.899 | 0.807 |
| **typo** | 6 | 1.000 | 1.000 | 1.000 | 0.931 | 1.000 | 0.889 | 0.999 | 1.000 | 1.000 |
| **korean** | 8 | 0.000 | 0.000 | 0.000 | 0.006 | 0.000 | 0.000 | 0.006 | 0.000 | 0.000 |

## Retrieval latency (ranking only, excludes query embedding)

- keyword: p50 0.08 ms, p95 3.17 ms
- semantic: p50 0.41 ms, p95 0.89 ms
- hybrid: p50 0.52 ms, p95 2.46 ms

## Hardest queries for hybrid (nDCG < 0.5)

- `something to keep my coffee hot all day` (paraphrase): nDCG 0.333; top-3: Kettlo Programmable Coffee Maker K142; Kettlo Barista Coffee Maker K434; Mixmaster Programmable Coffee Maker M475
- `record a podcast at home` (paraphrase): nDCG 0.140; top-3: Northbit 4K Webcam N633; Keyflow 4K Web Camera K452; Northbit Autofocus Web Camera N466
- `turn the lights off from my phone` (paraphrase): nDCG 0.353; top-3: Brightly Charging LED Desk Lamp B970; Brightly Charging LED Desk Lamp B870; Glimmer Outdoor Smart Plug G794
- `무선 마우스` (korean): nDCG 0.000; top-3: Sonora Waterproof Bluetooth Speaker S176; Sonora Waterproof Bluetooth Speaker S778; Sonora Wireless Studio Headphones S169
- `기계식 키보드` (korean): nDCG 0.000; top-3: Kettlo Programmable Coffee Maker K142; Kettlo Single-Serve Coffee Maker K357; Voltgo USB-C Universal Adapter V259
- `노이즈 캔슬링 헤드폰` (korean): nDCG 0.000; top-3: Deskwise Gas Spring Monitor Arm D450; Keyflow 4K Autofocus Web Camera K528; Brightly Programmable Standing Desk B829
- `허리 아플 때 좋은 의자` (korean): nDCG 0.000; top-3: Voltgo USB-C Universal Adapter V259; Voltgo 100W Portable Charger V555; Voltgo USB-C Universal Adapter V207
- `커피를 오래 따뜻하게 보관` (korean): nDCG 0.044; top-3: Ergonest L-Shaped Electric Standing Desk E454; Brightly Gas Spring Monitor Mount B869; Keyflow Adjustable Laptop Riser K135
- `여행용 보조배터리` (korean): nDCG 0.000; top-3: Keyflow 4K Autofocus Web Camera K528; Keyflow 4K Web Camera K809; Keyflow Adjustable Laptop Riser K135
- `로봇 청소기` (korean): nDCG 0.000; top-3: Brightly Gas Spring Monitor Mount B869; Brightly L-Shaped Electric Standing Desk B449; Brightly Dual Gas Spring Monitor Arm B728
- `요가 매트` (korean): nDCG 0.000; top-3: Roamly 20000mAh 100W Power Bank R813; Voltgo 20000mAh Portable Charger V788; Sonora Boom Arm Condenser Microphone S229
