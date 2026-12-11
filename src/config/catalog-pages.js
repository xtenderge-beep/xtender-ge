// Категории каталога /catalog/<slug> (владелец 2026-12-02): компании с такими услугами в карточке. Страница открыта поиску от
// MIN компаний. cats — разделы для заявки (доставка, подъём, мастер). words — слова для поиска. Грузинский — вычитать.
const MIN = 3;
const PAGES = [
 {
  "slug": "eleqtrikosebi",
  "extras": [
   "electrical"
  ],
  "cats": [
   "svc_cab27219d964"
  ],
  "related": [
   "santeqnikosebi",
   "eleqtrosaqoneli"
  ],
  "words": "ელექტრიკოსი ელექტრიკი электрик розетка проводка electrician wiring socket",
  "ka": {
   "name": "ელექტრიკოსები",
   "h1": "ელექტრიკოსები თბილისში",
   "intro": "კომპანიები, რომლებიც ელექტროსამუშაოებს ასრულებენ: გამოძახება, როზეტები, გაყვანილობა, ფარები.",
   "tips": [
    "ჰკითხეთ, რა ღირს გამოძახება და შედის თუ არა სამუშაოს ფასში.",
    "გაარკვიეთ, ვინ ყიდულობს კაბელსა და ავტომატებს.",
    "ჩაკეტვისას გამორთეთ მთავარი ავტომატი და ხელი არ მოკიდოთ სადენს."
   ]
  },
  "ru": {
   "name": "Электрики",
   "h1": "Электрики в Тбилиси",
   "intro": "Компании, которые делают электрику: выезд, розетки, проводка, щитки.",
   "tips": [
    "Спросите, сколько стоит выезд и входит ли он в цену работы.",
    "Уточните, кто покупает кабель и автоматы.",
    "При замыкании выключите главный автомат и не трогайте провода."
   ]
  },
  "en": {
   "name": "Electricians",
   "h1": "Electricians in Tbilisi",
   "intro": "Companies that do electrical work: call-outs, sockets, wiring, panels.",
   "tips": [
    "Ask what a visit costs and whether it is included in the job.",
    "Check who buys cable and breakers.",
    "In a short circuit switch off the main breaker and do not touch wires."
   ]
  }
 },
 {
  "slug": "santeqnikosebi",
  "extras": [
   "plumbing"
  ],
  "cats": [
   "svc_ddf01aac1746"
  ],
  "related": [
   "gatboba",
   "santeqnika-maghazia"
  ],
  "words": "სანტექნიკოსი სანტექნიკი сантехник кран труба засор канализация plumber pipe leak",
  "ka": {
   "name": "სანტექნიკოსები",
   "h1": "სანტექნიკოსები თბილისში",
   "intro": "კომპანიები სანტექნიკური სამუშაოებისთვის: ჟონვა, ონკანი, მილები, კანალიზაციის გაწმენდა.",
   "tips": [
    "ჟონვისას ჯერ წყალი ჩაკეტეთ.",
    "ჰკითხეთ, ცალკე ღირს თუ არა გამოძახება ღამით და დასვენების დღეს.",
    "გაარკვიეთ, რა გარანტიას იძლევიან სამუშაოზე."
   ]
  },
  "ru": {
   "name": "Сантехники",
   "h1": "Сантехники в Тбилиси",
   "intro": "Компании для сантехнических работ: протечка, краны, трубы, прочистка канализации.",
   "tips": [
    "При протечке сначала перекройте воду.",
    "Спросите, стоит ли отдельно выезд ночью и в выходной.",
    "Уточните, какую гарантию дают на работу."
   ]
  },
  "en": {
   "name": "Plumbers",
   "h1": "Plumbers in Tbilisi",
   "intro": "Companies for plumbing: leaks, taps, pipes, drain cleaning.",
   "tips": [
    "In a leak shut off the water first.",
    "Ask whether a night or weekend visit costs extra.",
    "Check what guarantee they give on the work."
   ]
  }
 },
 {
  "slug": "gatboba",
  "extras": [
   "heating"
  ],
  "cats": [
   "svc_ddf01aac1746"
  ],
  "related": [
   "santeqnikosebi",
   "santeqnika-maghazia"
  ],
  "words": "გათბობა ქვაბი радиатор отопление котел heating boiler radiator",
  "ka": {
   "name": "გათბობა",
   "h1": "გათბობის მონტაჟი და შეკეთება თბილისში",
   "intro": "კომპანიები გათბობის სისტემებისთვის: ქვაბი, რადიატორები, მილები.",
   "tips": [
    "დაასახელეთ ქვაბის მოდელი და შეცდომის კოდი.",
    "გაზის სამუშაოზე ჰკითხეთ ნებართვა.",
    "გათბობა სეზონამდე შეამოწმეთ, როცა რიგი ნაკლებია."
   ]
  },
  "ru": {
   "name": "Отопление",
   "h1": "Монтаж и ремонт отопления в Тбилиси",
   "intro": "Компании по отоплению: котлы, радиаторы, трубы.",
   "tips": [
    "Назовите модель котла и код ошибки.",
    "Для работ с газом спросите про допуск.",
    "Проверяйте отопление до сезона, когда очередь меньше."
   ]
  },
  "en": {
   "name": "Heating",
   "h1": "Heating installation and repair in Tbilisi",
   "intro": "Companies for heating: boilers, radiators, pipes.",
   "tips": [
    "Give the boiler model and error code.",
    "For gas work ask about the permit.",
    "Check heating before the season, when queues are shorter."
   ]
  }
 },
 {
  "slug": "samsheneblo-masalebi",
  "extras": [
   "building_materials"
  ],
  "cats": [
   "van",
   "movers"
  ],
  "related": [
   "saghebavebi",
   "kafel-metlakhi",
   "litoni"
  ],
  "words": "სამშენებლო მასალები ცემენტი თაბაშირმუყაო стройматериалы цемент гипсокартон building materials cement drywall",
  "ka": {
   "name": "სამშენებლო მასალები",
   "h1": "სამშენებლო მასალების მაღაზიები თბილისში",
   "intro": "მაღაზიები და კომპანიები, რომლებიც სამშენებლო მასალებს ყიდიან.",
   "tips": [
    "დათვალეთ მასალა 10 პროცენტი მარაგით.",
    "ჰკითხეთ, შედის თუ არა მიტანაში სართულზე ატანა.",
    "შეამოწმეთ, იღებენ თუ არა ზედმეტს უკან."
   ]
  },
  "ru": {
   "name": "Стройматериалы",
   "h1": "Магазины стройматериалов в Тбилиси",
   "intro": "Магазины и компании, которые продают строительные материалы.",
   "tips": [
    "Считайте материал с запасом около десяти процентов.",
    "Спросите, входит ли подъём на этаж в доставку.",
    "Уточните, принимают ли лишнее обратно."
   ]
  },
  "en": {
   "name": "Building materials",
   "h1": "Building material shops in Tbilisi",
   "intro": "Shops and companies that sell building materials.",
   "tips": [
    "Count materials with about ten percent spare.",
    "Ask whether delivery includes carrying upstairs.",
    "Check whether they take back what is left."
   ]
  }
 },
 {
  "slug": "saghebavebi",
  "extras": [
   "paints"
  ],
  "cats": [
   "van"
  ],
  "related": [
   "samsheneblo-masalebi",
   "khelsatskoebi"
  ],
  "words": "საღებავი краска лак грунт paint primer varnish",
  "ka": {
   "name": "საღებავები",
   "h1": "საღებავების მაღაზიები თბილისში",
   "intro": "სად ვიყიდოთ საღებავი, გრუნტი და ლაქი.",
   "tips": [
    "დაასახელეთ ზედაპირი და ოთახი: სველ წერტილს სხვა საღებავი სჭირდება.",
    "ერთი ფერი ერთ ჯერზე შეაზავეთ.",
    "ჰკითხეთ ხარჯი ერთ კვადრატულ მეტრზე."
   ]
  },
  "ru": {
   "name": "Краски",
   "h1": "Магазины красок в Тбилиси",
   "intro": "Где купить краску, грунт и лак.",
   "tips": [
    "Назовите поверхность и комнату: для влажной нужна другая краска.",
    "Один цвет колеруйте за один раз.",
    "Спросите расход на квадратный метр."
   ]
  },
  "en": {
   "name": "Paints",
   "h1": "Paint shops in Tbilisi",
   "intro": "Where to buy paint, primer and varnish.",
   "tips": [
    "Name the surface and room: wet rooms need another paint.",
    "Mix one colour in one batch.",
    "Ask the coverage per square metre."
   ]
  }
 },
 {
  "slug": "iataki",
  "extras": [
   "flooring"
  ],
  "cats": [
   "van",
   "movers"
  ],
  "related": [
   "kafel-metlakhi",
   "samsheneblo-masalebi"
  ],
  "words": "ლამინატი პარკეტი იატაკი ламинат паркет пол flooring laminate parquet",
  "ka": {
   "name": "ლამინატი და პარკეტი",
   "h1": "ლამინატი და პარკეტი თბილისში",
   "intro": "მაღაზიები იატაკის საფარისთვის: ლამინატი, პარკეტი, აქსესუარები.",
   "tips": [
    "აიღეთ 5–10 პროცენტით მეტი.",
    "ჰკითხეთ, ვინ აგებს და რა გარანტიაა.",
    "იატაკი დაგებამდე ოთახში უნდა დაისვენოს."
   ]
  },
  "ru": {
   "name": "Полы: ламинат и паркет",
   "h1": "Ламинат и паркет в Тбилиси",
   "intro": "Магазины напольных покрытий: ламинат, паркет, комплектующие.",
   "tips": [
    "Берите на пять или десять процентов больше.",
    "Спросите, кто укладывает и какая гарантия.",
    "Покрытие должно отлежаться в комнате до укладки."
   ]
  },
  "en": {
   "name": "Flooring",
   "h1": "Laminate and parquet in Tbilisi",
   "intro": "Flooring shops: laminate, parquet, accessories.",
   "tips": [
    "Take five to ten percent more.",
    "Ask who lays it and what the guarantee is.",
    "Let the flooring rest in the room before laying."
   ]
  }
 },
 {
  "slug": "kar-fanjara",
  "extras": [
   "doors_windows"
  ],
  "cats": [
   "van",
   "movers"
  ],
  "related": [
   "samsheneblo-masalebi",
   "litoni"
  ],
  "words": "კარი ფანჯარა дверь окно doors windows",
  "ka": {
   "name": "კარ-ფანჯარა",
   "h1": "კარ-ფანჯარა თბილისში",
   "intro": "კომპანიები კარებისა და ფანჯრებისთვის.",
   "tips": [
    "გაზომვა ოსტატს მიანდეთ.",
    "ჰკითხეთ, შედის თუ არა ფასში ძველის მოხსნა და გატანა.",
    "გაარკვიეთ დამზადების ვადა ხელშეკრულებაში."
   ]
  },
  "ru": {
   "name": "Двери и окна",
   "h1": "Двери и окна в Тбилиси",
   "intro": "Компании по дверям и окнам.",
   "tips": [
    "Замер доверьте мастеру.",
    "Спросите, входят ли в цену снятие и вывоз старых.",
    "Срок изготовления закрепите в договоре."
   ]
  },
  "en": {
   "name": "Doors and windows",
   "h1": "Doors and windows in Tbilisi",
   "intro": "Companies for doors and windows.",
   "tips": [
    "Let a specialist take measurements.",
    "Ask whether removing the old ones is included.",
    "Put the production time in the contract."
   ]
  }
 },
 {
  "slug": "eleqtrosaqoneli",
  "extras": [
   "electrical_goods"
  ],
  "cats": [
   "van"
  ],
  "related": [
   "eleqtrikosebi",
   "khelsatskoebi"
  ],
  "words": "ელექტრო განათება სანათი კაბელი кабель розетка светильник лампа lighting cable socket",
  "ka": {
   "name": "ელექტროსაქონელი",
   "h1": "ელექტროსაქონელი და განათება თბილისში",
   "intro": "მაღაზიები: კაბელი, როზეტები, ავტომატები, სანათები.",
   "tips": [
    "სია ელექტრიკოსთან ერთად შეადგინეთ.",
    "შეამოწმეთ კაბელის კვეთა და მარკირება.",
    "შეინახეთ ჩეკი გასაცვლელად."
   ]
  },
  "ru": {
   "name": "Электротовары и свет",
   "h1": "Электротовары и освещение в Тбилиси",
   "intro": "Магазины: кабель, розетки, автоматы, светильники.",
   "tips": [
    "Список составьте вместе с электриком.",
    "Проверьте сечение и маркировку кабеля.",
    "Сохраните чек для обмена."
   ]
  },
  "en": {
   "name": "Electrical goods and lighting",
   "h1": "Electrical goods and lighting in Tbilisi",
   "intro": "Shops: cable, sockets, breakers, lights.",
   "tips": [
    "Make the list with your electrician.",
    "Check cable size and marking.",
    "Keep the receipt for exchange."
   ]
  }
 },
 {
  "slug": "khelsatskoebi",
  "extras": [
   "tools"
  ],
  "cats": [
   "van"
  ],
  "related": [
   "samsheneblo-masalebi",
   "eleqtrosaqoneli"
  ],
  "words": "ხელსაწყო ინსტრუმენტი инструмент дрель болгарка tools drill",
  "ka": {
   "name": "ხელსაწყოები",
   "h1": "ხელსაწყოების მაღაზიები თბილისში",
   "intro": "სად ვიყიდოთ ხელისა და ელექტრო ხელსაწყოები.",
   "tips": [
    "ერთი სამუშაოსთვის ქირაობა შეიძლება იაფი იყოს.",
    "ჰკითხეთ სერვისი და სათადარიგო ნაწილები.",
    "შეამოწმეთ გარანტია ადგილზე."
   ]
  },
  "ru": {
   "name": "Инструмент",
   "h1": "Магазины инструмента в Тбилиси",
   "intro": "Где купить ручной и электроинструмент.",
   "tips": [
    "Для одной работы аренда может быть дешевле.",
    "Спросите про сервис и запчасти.",
    "Проверьте гарантию на месте."
   ]
  },
  "en": {
   "name": "Tools",
   "h1": "Tool shops in Tbilisi",
   "intro": "Where to buy hand and power tools.",
   "tips": [
    "For one job renting may be cheaper.",
    "Ask about service and spare parts.",
    "Check the guarantee on the spot."
   ]
  }
 },
 {
  "slug": "litoni",
  "extras": [
   "metal"
  ],
  "cats": [
   "van",
   "movers"
  ],
  "related": [
   "samsheneblo-masalebi",
   "kar-fanjara"
  ],
  "words": "ლითონი არმატურა металл арматура труба профиль metal rebar steel",
  "ka": {
   "name": "ლითონი და არმატურა",
   "h1": "ლითონი და არმატურა თბილისში",
   "intro": "კომპანიები ლითონის მასალებისთვის.",
   "tips": [
    "დააზუსტეთ ფასი ტონაზე თუ მეტრზეა.",
    "ჰკითხეთ ჭრა და მიტანა.",
    "შეამოწმეთ დიამეტრი და მარკა."
   ]
  },
  "ru": {
   "name": "Металл и арматура",
   "h1": "Металл и арматура в Тбилиси",
   "intro": "Компании, которые продают металл.",
   "tips": [
    "Уточните, цена за тонну или за метр.",
    "Спросите про резку и доставку.",
    "Проверьте диаметр и марку."
   ]
  },
  "en": {
   "name": "Metal and rebar",
   "h1": "Metal and rebar in Tbilisi",
   "intro": "Companies that sell metal.",
   "tips": [
    "Check if the price is per tonne or per metre.",
    "Ask about cutting and delivery.",
    "Check diameter and grade."
   ]
  }
 },
 {
  "slug": "santeqnika-maghazia",
  "extras": [
   "plumbing_goods"
  ],
  "cats": [
   "van"
  ],
  "related": [
   "santeqnikosebi",
   "kafel-metlakhi"
  ],
  "words": "სანტექნიკა ონკანი აბაზანა унитаз смеситель ванна душ faucet bathroom",
  "ka": {
   "name": "სანტექნიკის მაღაზიები",
   "h1": "სანტექნიკის მაღაზიები თბილისში",
   "intro": "ონკანები, აბაზანები, მილები და აქსესუარები.",
   "tips": [
    "ზომები და გამოყვანები ყიდვამდე გაზომეთ.",
    "ჰკითხეთ სათადარიგო ნაწილები.",
    "მონტაჟამდე შეამოწმეთ დაზიანება."
   ]
  },
  "ru": {
   "name": "Магазины сантехники",
   "h1": "Магазины сантехники в Тбилиси",
   "intro": "Смесители, ванны, трубы и комплектующие.",
   "tips": [
    "Измерьте размеры и выводы до покупки.",
    "Спросите про запчасти.",
    "Проверьте на повреждения до монтажа."
   ]
  },
  "en": {
   "name": "Plumbing goods",
   "h1": "Plumbing goods shops in Tbilisi",
   "intro": "Taps, baths, pipes and accessories.",
   "tips": [
    "Measure sizes and outlets before buying.",
    "Ask about spare parts.",
    "Check for damage before fitting."
   ]
  }
 },
 {
  "slug": "kafel-metlakhi",
  "extras": [
   "tiles_goods"
  ],
  "cats": [
   "van",
   "movers"
  ],
  "related": [
   "iataki",
   "santeqnika-maghazia"
  ],
  "words": "კაფელი მეტლახი плитка керамогранит tiles ceramic",
  "ka": {
   "name": "კაფელ-მეტლახი",
   "h1": "კაფელ-მეტლახი თბილისში",
   "intro": "მაღაზიები კაფელისა და კერამოგრანიტისთვის.",
   "tips": [
    "აიღეთ 10 პროცენტით მეტი და ერთი პარტიიდან.",
    "დათვალეთ წებო და საფუგე.",
    "მძიმე ყუთებისთვის ატანა წინასწარ დაგეგმეთ."
   ]
  },
  "ru": {
   "name": "Плитка",
   "h1": "Плитка и керамогранит в Тбилиси",
   "intro": "Магазины плитки и керамогранита.",
   "tips": [
    "Берите на десять процентов больше и из одной партии.",
    "Посчитайте клей и затирку.",
    "Подъём тяжёлых коробок спланируйте заранее."
   ]
  },
  "en": {
   "name": "Tiles",
   "h1": "Tiles in Tbilisi",
   "intro": "Tile and porcelain shops.",
   "tips": [
    "Take ten percent more and from one batch.",
    "Count glue and grout.",
    "Plan carrying heavy boxes in advance."
   ]
  }
 },
 {
  "slug": "saremonto-kompaniebi",
  "extras": [
   "renovation"
  ],
  "cats": [
   "svc_cab27219d964"
  ],
  "related": [
   "samsheneblo-masalebi",
   "kafel-metlakhi",
   "eleqtrikosebi"
  ],
  "words": "რემონტი სარემონტო ბინის რემონტი კარკასი ремонт ремонт квартир отделка под ключ renovation apartment renovation finishing",
  "ka": {
   "name": "სარემონტო კომპანიები",
   "h1": "ბინის რემონტის კომპანიები თბილისში",
   "intro": "კომპანიები, რომლებიც ბინას, სახლს ან ოფისს არემონტებენ: შავი, თეთრი და მწვანე კარკასი, კოსმეტიკური და კაპიტალური რემონტი.",
   "tips": [
    "მოითხოვეთ წერილობითი ხარჯთაღრიცხვა სამუშაოებისა და მასალების ცალ-ცალკე ჩამონათვალით.",
    "შეთანხმდით, ვინ ყიდულობს მასალას და ვინ ზიდავს მას სართულზე.",
    "ხელშეკრულებაში ჩაწერეთ ეტაპები, ვადები და გადახდა ეტაპების მიხედვით."
   ]
  },
  "ru": {
   "name": "Ремонтные компании",
   "h1": "Компании по ремонту квартир в Тбилиси",
   "intro": "Компании, которые ремонтируют квартиры, дома и офисы: чёрный, белый и зелёный каркас, косметический и капитальный ремонт.",
   "tips": [
    "Просите письменную смету, где работы и материалы расписаны отдельно.",
    "Договоритесь, кто покупает материалы и кто поднимает их на этаж.",
    "Впишите в договор этапы, сроки и оплату по этапам."
   ]
  },
  "en": {
   "name": "Renovation companies",
   "h1": "Apartment renovation companies in Tbilisi",
   "intro": "Companies that renovate apartments, houses and offices: black, white and green frame, cosmetic and full renovation.",
   "tips": [
    "Ask for a written estimate with works and materials listed separately.",
    "Agree who buys the materials and who carries them up.",
    "Put stages, deadlines and payment by stage into the contract."
   ]
  }
 },
 {
  "slug": "ventilacia",
  "extras": [
   "ventilation"
  ],
  "cats": [
   "van"
  ],
  "related": [
   "gatboba",
   "santeqnika-maghazia"
  ],
  "words": "ვენტილაცია კონდიციონერი ჰაერსატარი вентиляция кондиционер воздуховод ventilation air conditioning duct",
  "ka": {
   "name": "ვენტილაცია და კონდიციონერები",
   "h1": "ვენტილაცია და კონდიციონერები თბილისში",
   "intro": "კომპანიები, რომლებიც აწარმოებენ და ყიდიან ვენტილაციას, ჰაერსატარებს, სახანძრო ვენტილატორებს და კონდიციონერებს.",
   "tips": [
    "მოითხოვეთ სპეციფიკაცია: სიმძლავრე, ჰაერის ხარჯი და ხმაურის დონე.",
    "სახანძრო ვენტილაციისთვის ჰკითხეთ კლასი (F300, F400) და სერტიფიკატი.",
    "დააზუსტეთ, შედის თუ არა ფასში მიწოდება და მონტაჟი."
   ]
  },
  "ru": {
   "name": "Вентиляция и кондиционеры",
   "h1": "Вентиляция и кондиционеры в Тбилиси",
   "intro": "Компании, которые производят и продают вентиляцию, воздуховоды, противопожарные вентиляторы и кондиционеры.",
   "tips": [
    "Просите спецификацию: мощность, расход воздуха и уровень шума.",
    "Для противопожарной вентиляции уточните класс (F300, F400) и сертификат.",
    "Уточните, входят ли в цену доставка и монтаж."
   ]
  },
  "en": {
   "name": "Ventilation and air conditioning",
   "h1": "Ventilation and air conditioning in Tbilisi",
   "intro": "Companies that make and sell ventilation, air ducts, fire-safety fans and air conditioners.",
   "tips": [
    "Ask for a specification: capacity, airflow and noise level.",
    "For fire-safety ventilation, check the class (F300, F400) and the certificate.",
    "Check whether delivery and installation are included in the price."
   ]
  }
 },
 {
  "slug": "avejis-damzadeba",
  "extras": [
   "furniture_made"
  ],
  "cats": [
   "van",
   "movers"
  ],
  "related": [
   "iataki",
   "kar-fanjara"
  ],
  "words": "ავეჯი სამზარეულო კარადა შეკვეთით мебель кухня шкаф на заказ furniture kitchen cabinet custom made",
  "ka": {
   "name": "ავეჯი შეკვეთით",
   "h1": "ავეჯი შეკვეთით თბილისში",
   "intro": "კომპანიები, რომლებიც ავეჯს მომხმარებლის ზომებით აპროექტებენ და ამზადებენ: სამზარეულოები და კორპუსის ავეჯი.",
   "tips": [
    "მოითხოვეთ გაზომვა და პროექტი ხელშეკრულებამდე.",
    "დააზუსტეთ საყრდენი მასალა, ფასადის დაფარვა და ფურნიტურა: მათზეა დამოკიდებული ავეჯის გამძლეობა.",
    "ჰკითხეთ დამზადების ვადა და შედის თუ არა ფასში მიწოდება და მონტაჟი."
   ]
  },
  "ru": {
   "name": "Мебель на заказ",
   "h1": "Мебель на заказ в Тбилиси",
   "intro": "Компании, которые проектируют и делают мебель по размерам заказчика: кухни и корпусная мебель.",
   "tips": [
    "Просите замер и проект до подписания договора.",
    "Уточните материал каркаса, покрытие фасадов и фурнитуру: от них зависит срок службы мебели.",
    "Узнайте срок изготовления и входят ли в цену доставка и монтаж."
   ]
  },
  "en": {
   "name": "Custom furniture",
   "h1": "Custom furniture in Tbilisi",
   "intro": "Companies that design and make furniture to the customer’s measurements: kitchens and cabinet furniture.",
   "tips": [
    "Ask for measuring and a design before signing the contract.",
    "Check the carcass material, facade finish and hardware: they decide how long the furniture lasts.",
    "Ask about the lead time and whether delivery and installation are in the price."
   ]
  }
 },
 {
  "slug": "avejis-maghazia",
  "extras": [
   "furniture_shop"
  ],
  "cats": [
   "van",
   "movers"
  ],
  "related": [
   "avejis-damzadeba",
   "saxlis-nivtebi"
  ],
  "words": "ავეჯი მაღაზია დივანი საწოლი მაგიდა мебель магазин диван кровать стол шкаф furniture shop sofa bed table",
  "ka": {
   "name": "ავეჯის მაღაზიები",
   "h1": "ავეჯის მაღაზიები თბილისში",
   "intro": "სად ვიყიდოთ მზა ავეჯი: დივნები, საწოლები, მაგიდები, კარადები.",
   "tips": [
    "შეამოწმეთ, არის თუ არა ავეჯი საწყობში, თუ მოსატანია შეკვეთით და რა ვადაში.",
    "ჰკითხეთ მიწოდებისა და აწყობის ფასი.",
    "მოითხოვეთ გარანტია და დაბრუნების პირობები."
   ]
  },
  "ru": {
   "name": "Мебельные магазины",
   "h1": "Мебельные магазины в Тбилиси",
   "intro": "Где купить готовую мебель: диваны, кровати, столы, шкафы.",
   "tips": [
    "Уточните, есть ли мебель на складе или её привозят под заказ и в какие сроки.",
    "Спросите цену доставки и сборки.",
    "Попросите гарантию и условия возврата."
   ]
  },
  "en": {
   "name": "Furniture shops",
   "h1": "Furniture shops in Tbilisi",
   "intro": "Where to buy ready-made furniture: sofas, beds, tables, wardrobes.",
   "tips": [
    "Ask whether the item is in stock or ordered in, and how long it takes.",
    "Ask the price of delivery and assembly.",
    "Ask for the guarantee and return terms."
   ]
  }
 },
 {
  "slug": "saxlis-nivtebi",
  "extras": [
   "home_goods"
  ],
  "cats": [
   "van"
  ],
  "related": [
   "avejis-maghazia",
   "sabutovo-teqnika"
  ],
  "words": "სახლის ნივთები საყოფაცხოვრებო товары для дома посуда текстиль хозтовары home goods household kitchenware",
  "ka": {
   "name": "სახლის ნივთები",
   "h1": "სახლის ნივთების მაღაზიები თბილისში",
   "intro": "სად ვიყიდოთ საყოფაცხოვრებო და სახლის ნივთები: ჭურჭელი, ტექსტილი, დეკორი.",
   "tips": [
    "შეადარეთ ფასი რამდენიმე მაღაზიაში.",
    "მსხვილი შენაძენისას ჰკითხეთ მიწოდება.",
    "შეამოწმეთ დაბრუნების პირობები."
   ]
  },
  "ru": {
   "name": "Товары для дома",
   "h1": "Магазины товаров для дома в Тбилиси",
   "intro": "Где купить хозяйственные и домашние товары: посуда, текстиль, декор.",
   "tips": [
    "Сравните цену в нескольких магазинах.",
    "При крупной покупке спросите про доставку.",
    "Уточните условия возврата."
   ]
  },
  "en": {
   "name": "Home goods",
   "h1": "Home goods shops in Tbilisi",
   "intro": "Where to buy household goods: kitchenware, textiles, decor.",
   "tips": [
    "Compare prices in a few shops.",
    "For a large purchase ask about delivery.",
    "Check the return terms."
   ]
  }
 },
 {
  "slug": "sabutovo-teqnika",
  "extras": [
   "appliances_goods"
  ],
  "cats": [
   "van"
  ],
  "related": [
   "saxlis-nivtebi",
   "avejis-maghazia"
  ],
  "words": "ტექნიკა საყოფაცხოვრებო მაღაზია სარეცხი მანქანა მაცივარი бытовая техника магазин стиральная машина холодильник appliances shop washing machine fridge",
  "ka": {
   "name": "საყოფაცხოვრებო ტექნიკა",
   "h1": "საყოფაცხოვრებო ტექნიკის მაღაზიები თბილისში",
   "intro": "სად ვიყიდოთ სარეცხი მანქანა, მაცივარი, გაზქურა და სხვა საყოფაცხოვრებო ტექნიკა.",
   "tips": [
    "ჰკითხეთ გარანტია და სერვისცენტრი.",
    "ჰკითხეთ მიწოდებისა და მიერთების ფასი.",
    "შეამოწმეთ კომპლექტაცია გახსნისას."
   ]
  },
  "ru": {
   "name": "Бытовая техника",
   "h1": "Магазины бытовой техники в Тбилиси",
   "intro": "Где купить стиральную машину, холодильник, плиту и другую бытовую технику.",
   "tips": [
    "Спросите про гарантию и сервисный центр.",
    "Узнайте цену доставки и подключения.",
    "Проверьте комплектацию при получении."
   ]
  },
  "en": {
   "name": "Home appliances",
   "h1": "Home appliance shops in Tbilisi",
   "intro": "Where to buy a washing machine, fridge, cooker and other home appliances.",
   "tips": [
    "Ask about the guarantee and the service centre.",
    "Ask the price of delivery and hookup.",
    "Check what is in the box on delivery."
   ]
  }
 },
 {
  "slug": "teqnikis-gaqiravdeba",
  "extras": [
   "equipment_rental",
   "tool_rental",
   "scaffold_rental",
   "lift_rental"
  ],
  "cats": [
   "van",
   "movers"
  ],
  "related": [
   "khelsatskoebi",
   "saremonto-kompaniebi"
  ],
  "words": "გაქირავება ტექნიკა ხარაჩო ექსკავატორი ამწე аренда техники леса экскаватор автовышка прокат rental equipment scaffolding excavator lift",
  "ka": {
   "name": "ტექნიკის გაქირავება",
   "h1": "სამშენებლო ტექნიკისა და ხარაჩოს გაქირავება თბილისში",
   "intro": "სად ვიქირაოთ სამშენებლო ტექნიკა, ხარაჩო, ხელსაწყო და ავტოამწე.",
   "tips": [
    "დააზუსტეთ, ფასში შედის თუ არა ოპერატორი და საწვავი.",
    "ჰკითხეთ მინიმალური ვადა და დეპოზიტი.",
    "გადაიბარეთ ტექნიკა შემოწმებით."
   ]
  },
  "ru": {
   "name": "Аренда техники",
   "h1": "Аренда строительной техники и лесов в Тбилиси",
   "intro": "Где арендовать строительную технику, леса, инструмент и автовышку.",
   "tips": [
    "Уточните, входят ли в цену оператор и топливо.",
    "Спросите минимальный срок и залог.",
    "Принимайте технику с осмотром."
   ]
  },
  "en": {
   "name": "Equipment rental",
   "h1": "Construction equipment and scaffolding rental in Tbilisi",
   "intro": "Where to rent construction equipment, scaffolding, tools and aerial lifts.",
   "tips": [
    "Ask whether the operator and fuel are included.",
    "Ask the minimum period and the deposit.",
    "Inspect the machine when you take it."
   ]
  }
 },
 {
  "slug": "developerebi",
  "extras": [
   "developer"
  ],
  "cats": [],
  "related": [
   "saremonto-kompaniebi",
   "samsheneblo-masalebi"
  ],
  "words": "დეველოპერი სამშენებლო კომპანია ბინა новостройка девелопер застройщик квартира developer new build apartment",
  "ka": {
   "name": "დეველოპერები",
   "h1": "დეველოპერები და მშენებელი კომპანიები თბილისში",
   "intro": "კომპანიები, რომლებიც აშენებენ და ყიდიან საცხოვრებელ და კომერციულ ფართს.",
   "tips": [
    "შეამოწმეთ სამშენებლო ნებართვა და დასრულებული პროექტები.",
    "ხელშეკრულებაში დააფიქსირეთ ჩაბარების ვადა და მდგომარეობა.",
    "ეწვიეთ მიმდინარე ობიექტს."
   ]
  },
  "ru": {
   "name": "Девелоперы",
   "h1": "Девелоперы и строительные компании в Тбилиси",
   "intro": "Компании, которые строят и продают жилую и коммерческую площадь.",
   "tips": [
    "Проверьте разрешение на строительство и сданные проекты.",
    "Зафиксируйте в договоре срок и состояние сдачи.",
    "Посмотрите действующую стройплощадку."
   ]
  },
  "en": {
   "name": "Developers",
   "h1": "Developers and construction companies in Tbilisi",
   "intro": "Companies that build and sell residential and commercial space.",
   "tips": [
    "Check the building permit and completed projects.",
    "Put the handover date and condition in the contract.",
    "Visit a current building site."
   ]
  }
 },
 {
  "slug": "arqitektorebi",
  "extras": [
   "design_arch"
  ],
  "cats": [],
  "related": [
   "saremonto-kompaniebi",
   "developerebi"
  ],
  "words": "არქიტექტორი დიზაინერი დიზაინი პროექტი ინტერიერი архитектор дизайнер дизайн интерьера проект проектирование инженер architect designer interior design engineering",
  "ka": {
   "name": "არქიტექტურა და დიზაინი",
   "h1": "არქიტექტორები და დიზაინერები თბილისში",
   "intro": "არქიტექტურული ბიუროები, ინტერიერის დიზაინერები და საპროექტო კომპანიები.",
   "tips": [
    "ნახეთ დასრულებული პროექტების პორტფოლიო.",
    "დააზუსტეთ, რა შედის პროექტში: ესკიზი, სამუშაო ნახაზები, ავტორის ზედამხედველობა.",
    "შეთანხმდით ფასსა და ვადებზე წერილობით."
   ]
  },
  "ru": {
   "name": "Архитектура и дизайн",
   "h1": "Архитекторы и дизайнеры в Тбилиси",
   "intro": "Архитектурные бюро, дизайнеры интерьера и проектные компании.",
   "tips": [
    "Посмотрите портфолио готовых проектов.",
    "Уточните, что входит в проект: эскиз, рабочие чертежи, авторский надзор.",
    "Зафиксируйте цену и сроки письменно."
   ]
  },
  "en": {
   "name": "Architecture and design",
   "h1": "Architects and designers in Tbilisi",
   "intro": "Architecture studios, interior designers and design companies.",
   "tips": [
    "Look at the portfolio of finished projects.",
    "Ask what the project includes: sketch, working drawings, author supervision.",
    "Agree the price and timing in writing."
   ]
  }
 }
];
module.exports = { MIN, PAGES };
