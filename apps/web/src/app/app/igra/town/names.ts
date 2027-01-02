// What things are called: goods, what goes into them, buildings. What the screens say is in words.ts.
export const GOOD_NAMES = {
  patyr: "Патыр «Юбилейный»", "bun-crumb": "Булочка с посыпкой", "cr-nutella": "Круассан «Шоколад и орех»", baguette: "Багет", vatrushka: "Ватрушка с вишней",
  frambini: "Торт «Фрамбини»", cloud: "Десерт «Облако»", norwegian: "Норвежский торт", "cr-pistachio": "Круассан «Фисташка»", village: "Хлеб «Деревенский»",
  borodinsky: "Хлеб «Бородинский»", tiramisu: "Тирамису",
  "meringue-roll": "Меренговый рулет", "cr-banoffee": "Круассан «Баноффи»", "san-sebastian": "Сан-Себастьян", "three-choc": "Торт «Три шоколада»", banana: "Банан в шоколаде",
  "pistachio-dessert": "Десерт «Фисташка»",
} as const;
export const INGREDIENT_NAMES = {
  flour: "мука", bran: "отруби", rye: "ржаная мука", milk: "молоко", butter: "масло", cream: "сливки", curd: "творог", egg: "яйца", berries: "ягоды",
  sugar: "сахар", nuts: "орехи", choc: "шоколад", banana: "бананы", sesame: "кунжут", starter: "закваска",
} as const;
export const YARD_NAMES = { mill: "Мельница", farm: "Ферма", garden: "Ягодный сад", station: "Станция" } as const;
/** The evening's own rule. */
export const RULE_NAMES = { birthday: "Именинник", dairy: "Молоковоз", cat: "Кот едет с нами", new: "Все за новым" } as const;
/** The van by its places: 3, 4, 5–6, 7. */
export const VAN_NAMES = ["Тележка", "Грузовой мотороллер", "Фургон", "Большой фургон"] as const;
export const KIND_NAMES = {
  bakery: "Пекарня", mill: "Мельница", farm: "Ферма", station: "Станция", puff: "Слоёная", cakes: "Тортовая", garden: "Ягодный сад",
  flowers: "Цветочная лавка", cafe: "Кофейня", fountain: "Фонтан", school: "Школа", stage: "Летняя сцена", market: "Рынок", carousel: "Карусель", library: "Библиотека", tea: "Чайная-юрта",
  hall: "Праздничный зал", cinema: "Кинотеатр", museum: "Музей хлеба", lookout: "Смотровая башня", music: "Музыкальная школа", green: "Оранжерея",
  home: "Дом", present: "Подарок", plinth: "Подарок из магазина", monument: "Памятник", swing: "Алтыбақан",
  tulips: "Тюльпаны", daisies: "Ромашки", birch: "Берёза", lilac: "Гортензия", spruce: "Ёлка", tree: "Липа", cherry: "Вишня", hedge: "Живая изгородь", wattle: "Плетень", fence: "Белый заборчик", lamp: "Фонарь", bench: "Скамья",
  stone: "Камень с орнаментом", birdhouse: "Скворечник", birdbath: "Птичья купальня", bed: "Клумба", barrel: "Бочка с цветами", sign: "Указатель «Ақтөбе»", parasol: "Зонтик со столиком", sandbox: "Песочница", breadcart: "Тележка с хлебом",
  flags: "Флаги с орнаментом", arch: "Арка из цветов", clock: "Часы", gazebo: "Беседка", wheat: "Скульптура «Колос»", icecream: "Киоск мороженого", pond: "Прудик", yurt: "Юрта-шатёр", balloon: "Воздушный шар",
} as const;
