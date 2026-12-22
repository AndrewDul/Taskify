# Taskify · audyt interfejsu

## Etap XII · wyniki po poprawkach

W tym samym zestawie 36 stanów i siedmiu rozmiarów okna przeszło 252 z 252 prób. Sprawdziliśmy Chromium na danych demonstracyjnych. W tym przebiegu liczba pomiarów spadła o cztery, ponieważ na najwęższych ekranach skrót do wyczyszczenia wersji demonstracyjnej ustępuje miejsca narzędziom. Dostęp do tej czynności pozostaje w ustawieniach.

| Miara | Przed | Po |
| --- | ---: | ---: |
| Wystąpienia kontrolek | 4 881 | 4 877 |
| Bok poniżej 24 px | 484 | 0 |
| Pary w odległości od 0 do poniżej 4 px | 582 | 14 |
| Pary przecinających się prostokątów przed uwzględnieniem przewijania | 148 | 131 |
| Widoki z początkowo zakrytym środkiem kontrolki | 39 | 34 |
| Kontrolki nadal niedostępne po przewinięciu do środka | 0 | 0 |
| Widoczne przecięcia po uwzględnieniu granic przewijania | brak pomiaru | 0 |

W edytorze szkicu przy szerokości 320 px przycisk dodawania ma 38 × 39 px. Wcześniej miał 20,5 × 34 px. Pole trafienia znacznika wykonania zadania ma 42 × 42 px na telefonie i 40 × 40 px na komputerze. W panelu bocznym, kalendarzu i przełącznikach dodaliśmy odstępy. Skrót Ask Tasky znajduje się na górnym pasku modułu na komputerze. W konfiguracji przestrzeni lista i przycisk zapisu mają osobne obszary. Rozmowa przewija się nad polem wpisywania.

W 20 widokach prostokąty nadal przecinają się w pełnych współrzędnych dokumentu. Nowy pomiar ogranicza każdy z nich do widocznej części okna i kontenerów przewijania. Nie wykazał przecięć większych niż 1 px na obu osiach. Pozostałe małe odległości dotyczą rozwiniętych suwaków samopoczucia, konfiguracji przestrzeni i szkicu. Test sprawdza też środek początkowo zasłoniętej kontrolki po przewinięciu. Nie ocenia każdego punktu dotyku ani czytelności wszystkich tekstów. W całym zestawie nie było poziomego przepełnienia ani przyciętych przycisków według kryteriów poniżej.

Po kompilacji uruchom `node scripts/audit-layout.mjs` i osobno `node scripts/audit-layout.mjs --motion`. Audyt zatrzymuje się z błędem m.in. przy widocznym przecięciu, polu poniżej 24 px, niedostępnym środku po przewinięciu lub przycisku dodawania poniżej 38 px. Pełny test przeglądarkowy sprawdza również ograniczenie ruchu przy 320 × 568 px.

## Etap XII · animacje

Usunęliśmy powtarzane rozmycie z okien i ich przycisków. Nadal widać szkło oraz rozmycie tła pod oknem. Animacje sieci wstrzymują się po jego otwarciu i wznawiają po zamknięciu.

Pierwsza osobna próba dała niestabilne wyniki. Przy 1440 × 900 najdłuższa przerwa w ustawieniach wyniosła 250 ms. W pobliżu pomiaru występowało też duże obciążenie komputera innymi procesami. Aby porównać wersje, uruchomiliśmy kompilacje sprzed i po zmianach w tej samej sesji Chromium, na tym samym serwerze testowym, w osobnych kontekstach. Dla każdego rozmiaru wykonaliśmy po trzy pary prób, odwracając kolejność w środkowej parze. Próg długiego odstępu między wywołaniami requestAnimationFrame to 50,1 ms. Kolumna p95 przedstawia zakres 95. percentyla z trzech prób.

| Okno | Czynność | p95 przed (ms) | p95 po (ms) | Długie / wszystkie przed | Długie / wszystkie po |
| --- | --- | ---: | ---: | ---: | ---: |
| 390 × 844 | Spoczynek | 16,7 | 16,8 | 0 / 156 | 0 / 157 |
| 390 × 844 | Odpowiedź czatu | 16,7–16,8 | 16,7–16,8 | 0 / 171 | 0 / 171 |
| 390 × 844 | Ustawienia | 33,3–33,4 | 16,8 | 0 / 147 | 0 / 165 |
| 390 × 844 | Panel boczny | 16,7 | 16,8 | 0 / 166 | 0 / 164 |
| 1440 × 900 | Spoczynek | 16,7–16,8 | 16,7–16,8 | 0 / 156 | 0 / 156 |
| 1440 × 900 | Odpowiedź czatu | 33,3–33,4 | 16,8–33,3 | 0 / 145 | 0 / 167 |
| 1440 × 900 | Ustawienia | 66,6–66,7 | 50,0 | 12 / 123 | 4 / 125 |
| 1440 × 900 | Panel boczny | 33,3–33,4 | 33,3–33,4 | 0 / 207 | 0 / 200 |

W ustawieniach na komputerze najdłuższy odstęp w próbach porównawczych spadł z 83,3 do 66,7 ms. Nadal zdarzają się wyraźne opóźnienia. W obu wersjach zakończyliśmy wszystkie 48 pomiarów animacji. Końcowa kontrola wielkości przycisku prawidłowo zgłosiła starszą wersję z wysokością 34 lub 35 px. Nowa miała 39 px we wszystkich sześciu próbach. Wyniki dotyczą Chromium bez okna i emulowanych wymiarów ekranu. Warto je powtórzyć na telefonie i komputerze z akceleracją sprzętową.

W dodatkowej serii obejmującej wyłącznie nową wersję przy otwieraniu ustawień na komputerze 11 ze 116 odstępów przekroczyło próg, a maksimum wyniosło 66,8 ms. W pozostałych siedmiu kombinacjach nie było przekroczeń. Wynik 4 ze 125 z porównania nie jest stałą gwarancją płynności.

## Etap XI · pomiar przed poprawkami

W Chromium sprawdziliśmy 36 stanów w siedmiu rozmiarach okna. Pomiary objęły 4 881 wystąpień aktywnych kontrolek. Ten sam przycisk może wystąpić w wielu widokach. Test działa na danych demonstracyjnych i w osobnej sesji przeglądarki, w języku angielskim. Wymiary podano w pikselach CSS.

Po `npm run build` uruchom `node scripts/audit-layout.mjs`. Plik `artifacts/layout-audit.json` zawiera wymiary, współrzędne, odstępy i pary przecinających się prostokątów. Liczymy przecięcie powyżej 1 px na obu osiach. Nie liczymy relacji rodzic–dziecko. Przy polach wyboru uwzględniamy etykietę. Pomijamy nieaktywne sekcje oraz zawartość zamkniętych elementów details. Sprawdzamy osobno rozwinięte suwaki i powiązane zadania.

| Okno | Liczba pomiarów kontrolek | Widoki z przecięciami | Widoki z zakrytym środkiem | Nadal zakryte po wyśrodkowaniu |
| --- | ---: | ---: | ---: | ---: |
| 320 × 568 | 699 | 3 | 4 | 0 |
| 360 × 640 | 699 | 4 | 6 | 0 |
| 390 × 844 | 699 | 3 | 4 | 0 |
| 844 × 390 | 699 | 5 | 8 | 0 |
| 768 × 1024 | 699 | 2 | 3 | 0 |
| 1024 × 768 | 693 | 6 | 8 | 0 |
| 1440 × 900 | 693 | 5 | 6 | 0 |

W 252 pomiarach nie wykryliśmy poziomego przewijania całej strony, wyjścia aktywnych kontrolek poza boczne krawędzie ani przycięcia przycisków według testu wymiarów. W 28 widokach prostokąty kontrolek przecinały się. W 39 widokach inny element zasłaniał środek co najmniej jednej kontrolki. Te pomiary odpowiadają na różne pytania. Pasek może zasłaniać pole nawet wtedy, gdy na pasku nie ma przycisku w tym miejscu. Test ponownie sprawdził zakryte środki przez elementFromPoint po przewinięciu do środka. Wszystkie były wtedy dostępne. Nie jest to dowód, że każdy punkt kontrolki jest osiągalny lub że wszystkie teksty są czytelne.

## Co wymaga uwagi

1. **Małe pola dotykowe.** W 484 pomiarach co najmniej jeden wymiar był mniejszy niż 24 px. To próg użyty do przeglądu, bez orzekania o zgodności ze standardem. Przy szerokości 320 px przycisk dodawania w edytorze szkicu miał 20,5 × 34 px. Przy szerokości 360 px miał 26,1 × 34 px. Przełączniki wykonania zadań mierzyły 22 × 33 px, a odnośnik do ustawień w budziku i przypomnieniu 45,3 × 19,8 px. W pierwszej kolejności warto zwiększyć niewidoczne pola trafienia tam, gdzie pozwalają na to odstępy.
2. **Zakrywanie przy przewijaniu.** W konfiguracji obszarów pasek zapisu zachodzi na listę. W szkicu i rozwiniętej ankiecie pola przechodzą pod nagłówkiem lub paskiem rozmowy. Przy 844 × 390 px przegląd dnia i pamięć konkurują o miejsce. Na komputerze pływający przycisk Ask Tasky może zasłonić fragment wierszy kalendarza, zadań lub finansów. Warto rozważyć dodatkowy margines przewijania i ponowić próbę z otwartą klawiaturą systemową.
3. **Odstępy.** Test oznaczył 582 sąsiadujące pary z przerwą od 0 do mniej niż 4 px. Są wśród nich segmenty wspólnych przełączników. Przed zmianami należy oddzielić je od niezależnych czynności. Szczególnej uwagi wymagają narzędzia szkicu i kolejność obszarów.
4. **Liczba czynności.** Na ekranie startowym nowy wpis wymaga jednego kliknięcia do formularza. Zmiana rodzaju wymaga jeszcze otwarcia listy i wyboru. Z poziomu finansów rachunek i budżet otwierają się bezpośrednio. Na wąskim ekranie przypięty panel może wymagać ręcznego zwinięcia po wyborze modułu. To koszt wybranego trybu przypiętego. Zachowaliśmy sposób działania i wygląd.

## Formularze przy 360 × 640 px

| Stan | Kontrolki | Najmniejsza przerwa | Uwagi |
| --- | ---: | ---: | --- |
| Zadanie, wydarzenie, nauka | po 21 | 6 | Tytuł 312 × 47,2 px, typ i grupa po 149,5 × 46 px |
| Nawyk | 22 | 6 | Dodatkowy koniec powtarzania |
| Zakupy, wydatek | po 9 | 10 | Zamknięcie 34 × 34 px |
| Cel | 12 | 10 | Etykieta pola wyboru 149,5 × 23 px |
| Budzik, przypomnienie prywatne | 15, 13 | 10 | Niski odnośnik do ustawień |
| Budżet, rachunek | 6, 12 | 14, 10 | Bez przecięcia kontrolek |
| Konto, ustawienia, pamięć | 5, 15, 4 | 14, 10, 12 | Pamięć wymaga przewijania |
| Konfiguracja obszarów | 92 | 3,9 | Przyklejony zapis |
| Szkic, edycja szkicu | 19, 31 | 3, 3 | Zwężenie przycisku dodawania |
| Samopoczucie, pełna ankieta | 20, 29 | 3, 2 | Sprawdzono sekcję po rozwinięciu |

Pozostałe pomiary obejmują ekran startowy, prywatność, instalację, przypomnienia, skupienie, nawigację, wyszukiwanie, dzisiejszy plan, kalendarz, zadania, naukę, zakupy, cele i ich powiązania, rutyny, statystyki i finanse. Są to stany podstawowe na koncie demonstracyjnym. Testy funkcjonalne osobno sprawdzają konta, błędy zapisu, potwierdzenia i konflikty. Nie objęto wszystkich możliwych treści, poziomów powiększenia, ról administracyjnych ani sprzętowych klawiatur ekranowych.

## Płynność

Uruchom `node scripts/audit-layout.mjs --motion`, aby powtórzyć próbę ruchu po trzy razy w każdym rozmiarze. Raport lokalny trafia do `artifacts/motion-audit.json`. Rejestrujemy odstępy między wywołaniami requestAnimationFrame podczas czynności oraz przez kolejne 850 ms. Wynik obejmuje pracę przeglądarki i automatyzacji. Nie mierzy bezpośrednio klatek wyrenderowanych przez ekran telefonu.

W próbie z równolegle trwającymi testami na komputerze przerwa przy ustawieniach i odpowiedzi Tasky’ego sięgnęła 266,6 ms. W momencie otwierania okna aplikacja wstrzymuje teraz rysowanie misia pod spodem i wznawia je po powrocie. Nie zmienialiśmy stylów, tempa przejść ani efektu szkła.

### Powtórka bez równoległych testów AI

W dodatkowej próbie wstrzymaliśmy również animacje sieci neuronowej pod otwartym oknem. Zmiana dotyczy tylko stanu odtwarzania. Test sprawdza zatrzymanie i wznowienie po zamknięciu. Poniższa tabela łączy trzy próby na rozmiar. Kolumna p95 podaje zakres 95. percentyla odstępów w osobnych próbach. Za długi odstęp przyjęto ponad 50,1 ms z tolerancją na precyzję zegara.

| Okno | Czynność | p95 w ms | Maksimum w ms | Długie / wszystkie odstępy |
| --- | --- | ---: | ---: | ---: |
| 390 × 844 | Spoczynek | 16,7–16,8 | 16,8 | 0 / 156 |
| 390 × 844 | Odpowiedź czatu | 16,7–33,2 | 50,0 | 0 / 172 |
| 390 × 844 | Ustawienia | 33,3–33,4 | 50,0 | 0 / 140 |
| 390 × 844 | Panel boczny | 16,8–33,4 | 49,9 | 0 / 147 |
| 1440 × 900 | Spoczynek | 16,7–33,2 | 33,4 | 0 / 154 |
| 1440 × 900 | Odpowiedź czatu | 49,9–83,4 | 116,7 | 3 / 104 |
| 1440 × 900 | Ustawienia | 83,3–100,1 | 150,0 | 15 / 105 |
| 1440 × 900 | Panel boczny | 33,4–50,1 | 66,6 | 4 / 172 |

Przed wstrzymaniem sieci na komputerze w ustawieniach odnotowaliśmy 22 długie odstępy na 41 i maksimum 200 ms. Po zmianie spadł udział długich odstępów, ale otwarcie tego okna nadal jest najmniej płynne. W następnym kroku warto zmierzyć koszt kompozycji warstw szkła na komputerze użytkownika z akceleracją graficzną. Nie należy przenosić pomiarów z trybu headless na rzeczywiste urządzenia bez dodatkowej próby.
