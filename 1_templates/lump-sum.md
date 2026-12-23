# Σύμβαση Παροχής Υπηρεσιών – Services Agreement

## Notes before signing

Internal file made by the services agreement kit. Send only the Word or PDF files, never this file.

## Μέρος Α – Ελληνικό κείμενο

{{sign_place}}, σήμερα {{sign_date}}, μεταξύ των:

**(α)** της ετερόρρυθμης εταιρείας «{{prov_trade}}» {{prov_reg_name}}, με έδρα {{prov_address}}, ΑΦΜ {{prov_afm}}, ΔΟΥ {{prov_doy}}, αρ. ΓΕΜΗ {{prov_gemi}}, email {{prov_email}}, που εκπροσωπείται νόμιμα (εκπρόσωπος: {{prov_rep_name}}, {{prov_rep_role}}) (εφεξής ο «**Πάροχος**»), και

**(β)** της εταιρείας «{{cli_name}}», με έδρα {{cli_address}}, ΑΦΜ {{cli_afm}}, ΔΟΥ {{cli_doy}}, αρ. ΓΕΜΗ {{cli_gemi}}, email {{cli_email}}, που εκπροσωπείται νόμιμα (εκπρόσωπος: {{cli_rep_name}}, {{cli_rep_role}}) (εφεξής ο «**Πελάτης**»),

Λαμβάνοντας υπόψη ότι:

(Α) Ο Πάροχος παρέχει υπηρεσίες φιλοξενίας, ασφάλειας και συμβουλευτικής πληροφορικής και διαθέτει την αναγκαία τεχνογνωσία και υποδομή.

(Β) Ο Πελάτης επιθυμεί να αναθέσει στον Πάροχο τις Υπηρεσίες της Σύμβασης.

(Γ) Τα μέρη είναι συνδεδεμένα πρόσωπα και συμφωνούν ότι η συνεργασία τους διέπεται από όρους που θα ίσχυαν μεταξύ ανεξάρτητων μερών (Άρθρο 12.9).

συμφωνήθηκαν και έγιναν αμοιβαία αποδεκτά τα ακόλουθα:

### Άρθρο 1 – Ορισμοί και αντικείμενο

1.1 Ορισμοί. Στη Σύμβαση οι παρακάτω όροι έχουν την εξής έννοια:

- «**Σύμβαση**»: το παρόν έγγραφο μαζί με τα Παραρτήματά του.
- «**Υπηρεσίες**»: οι υπηρεσίες που περιγράφει το Άρθρο 2.
- «**Παραδοτέα**»: οι εκθέσεις, τα σχέδια και κάθε άλλο έγγραφο που παραδίδει ο Πάροχος κατά την εκτέλεση της Σύμβασης.
- «**εργάσιμη ημέρα**»: κάθε ημέρα από Δευτέρα έως Παρασκευή, εκτός από τις επίσημες αργίες στην Ελλάδα.
- «**Ημερομηνία Έναρξης**»: η ημερομηνία που ορίζει το Άρθρο 6.1.

1.2 Ο Πάροχος αναλαμβάνει να παρέχει στον Πελάτη υπηρεσίες (α) φιλοξενίας (hosting), (β) αξιολόγησης ασφάλειας (security assessment) και (γ) συμβουλευτικής πληροφορικής (consulting), όπως περιγράφονται στο Άρθρο 2.

1.3 Τα Παραρτήματα 1 (Επίπεδα εξυπηρέτησης), 2 (Εξουσιοδότηση ελέγχου ασφάλειας), 3 (Επεξεργασία προσωπικών δεδομένων) και 4 (Ανάλυση αμοιβής) αποτελούν αναπόσπαστο μέρος της Σύμβασης. Αν συγκρούονται με το κυρίως κείμενο, υπερισχύει το κυρίως κείμενο, εκτός από τα θέματα προσωπικών δεδομένων, όπου υπερισχύει το Παράρτημα 3.

### Άρθρο 2 – Αναλυτική περιγραφή Υπηρεσιών

**2.1 Υπηρεσίες φιλοξενίας (Hosting)**

- Διάθεση περιβάλλοντος φιλοξενίας για τα συστήματα: {{hosted_systems}}.
- Πόροι: {{res_vcpu}} vCPU, {{res_ram}} GB RAM, {{res_storage}} GB αποθηκευτικός χώρος, {{res_traffic}} TB μηνιαία κίνηση.
- Τοποθεσία δεδομένων: {{data_location}}, εντός Ευρωπαϊκής Ένωσης.
- Αρχική εγκατάσταση, παραμετροποίηση και μεταφορά των υφιστάμενων συστημάτων του Πελάτη.
- Παρακολούθηση λειτουργίας και εγκατάσταση ενημερώσεων ασφαλείας στο λειτουργικό σύστημα και στην πλατφόρμα.
- Αντίγραφα ασφαλείας {{backup_freq}}, με διατήρηση {{backup_days}} ημερών και δοκιμή επαναφοράς ανά {{restore_every}}.
- Τεχνική υποστήριξη και επίπεδα εξυπηρέτησης σύμφωνα με το Παράρτημα 1.

**2.2 Αξιολόγηση ασφάλειας (Security Assessment)**

- Καθορισμός εύρους και κανόνων διεξαγωγής, σύμφωνα με το Παράρτημα 2.
- Έλεγχος ευπαθειών στα συστήματα του εύρους και επιβεβαίωση των ευρημάτων.
{{?pentest}}- Δοκιμή παρείσδυσης (penetration test): {{pentest_scope}}.
- Έλεγχος ρυθμίσεων, δικαιωμάτων πρόσβασης και πολιτικών αντιγράφων ασφαλείας.
- Γραπτή έκθεση με σύνοψη για τη διοίκηση, ευρήματα ανά βαθμό κινδύνου και προτάσεις αποκατάστασης.
- Παρουσίαση ευρημάτων και {{retests}} εντός {{retest_days}} ημερών από την παράδοση της έκθεσης.

**2.3 Συμβουλευτικές υπηρεσίες (Consulting)**

- Συμβουλές για αρχιτεκτονική, υποδομές, cloud, αυτοματοποίηση και ασφάλεια πληροφοριακών συστημάτων.
- Αποτύπωση της υφιστάμενης κατάστασης και γραπτό σχέδιο βελτιώσεων με προτεραιότητες.
- Υποστήριξη στην αξιολόγηση προμηθευτών και τεχνικών λύσεων.
- Συνάντηση προόδου ανά {{meeting_every}}.
- Συνολικά έως {{consult_hours}} ώρες συμβουλευτικής. Οι αχρησιμοποίητες ώρες {{carry_over}} μετά τη λήξη της Σύμβασης.

2.4 Εκτός αντικειμένου. Δεν περιλαμβάνονται, εκτός αν συμφωνηθεί γραπτώς: ανάπτυξη λογισμικού, άδειες χρήσης τρίτων, προμήθεια εξοπλισμού, υλοποίηση των διορθώσεων που προτείνει η έκθεση ασφάλειας σε συστήματα που δεν διαχειρίζεται ο Πάροχος, και έξοδα ταξιδιών.

2.5 Αλλαγές. Κάθε πρόσθετη εργασία εκτελείται μόνο μετά από γραπτή αποδοχή (και με email) της περιγραφής, του κόστους και του χρόνου της. Χρέωση πρόσθετων εργασιών: {{hourly_rate}} € ανά ώρα, πλέον ΦΠΑ.

2.6 Ανεξαρτησία ελέγχου. Ο Πελάτης γνωρίζει ότι ο Πάροχος είναι συνδεδεμένο με αυτόν πρόσωπο (Άρθρο 12.9) και ότι φιλοξενεί συστήματα που ενδέχεται να περιλαμβάνονται στο εύρος της αξιολόγησης. Για τους λόγους αυτούς, η αξιολόγηση δεν αποτελεί ανεξάρτητο έλεγχο τρίτου και ο Πελάτης μπορεί να αναθέσει με δική του δαπάνη ανεξάρτητο έλεγχο.

### Άρθρο 3 – Υποχρεώσεις του Παρόχου

Ο Πάροχος υποχρεούται:

3.1 να παρέχει τις Υπηρεσίες με την επιμέλεια και την τεχνογνωσία έμπειρου επαγγελματία του κλάδου·

3.2 να διαθέτει κατάλληλα καταρτισμένο προσωπικό και να ορίσει υπεύθυνο επικοινωνίας: {{prov_contact}}·

3.3 να τηρεί τα επίπεδα εξυπηρέτησης του Παραρτήματος 1·

3.4 να εφαρμόζει κατάλληλα τεχνικά και οργανωτικά μέτρα για την προστασία των συστημάτων και δεδομένων του Πελάτη·

3.5 να λαμβάνει και να ελέγχει αντίγραφα ασφαλείας, όπως ορίζει το Άρθρο 2.1·

3.6 να ειδοποιεί τον Πελάτη για προγραμματισμένη συντήρηση τουλάχιστον {{maint_notice}} πριν·

3.7 να ενημερώνει τον Πελάτη για περιστατικό ασφάλειας που τον αφορά χωρίς αδικαιολόγητη καθυστέρηση και το αργότερο εντός {{incident_hours}} ωρών αφότου το αντιληφθεί·

3.8 να διενεργεί ελέγχους ασφάλειας μόνο στα συστήματα, στον χρόνο και με τις μεθόδους που εγκρίνει το Παράρτημα 2·

3.9 να γνωστοποιεί αμέσως κάθε κρίσιμη ευπάθεια, χωρίς να περιμένει την τελική έκθεση·

3.10 να παραδώσει την έκθεση αξιολόγησης εντός {{report_days}} εργάσιμων ημερών από την ολοκλήρωση των ελέγχων·

3.11 να ευθύνεται για τους υπεργολάβους του όπως για τις δικές του πράξεις·

3.12 κατά τη λήξη, να παραδώσει τα δεδομένα του Πελάτη σύμφωνα με το Άρθρο 6.5.

### Άρθρο 4 – Υποχρεώσεις του Πελάτη

Ο Πελάτης υποχρεούται:

4.1 να καταβάλλει εμπρόθεσμα την αμοιβή και τον ΦΠΑ σύμφωνα με το Άρθρο 5·

4.2 να παρέχει εγκαίρως τις πληροφορίες, προσβάσεις και εγκρίσεις που χρειάζεται ο Πάροχος·

4.3 να ορίσει υπεύθυνο επικοινωνίας με εξουσία λήψης αποφάσεων: {{cli_contact}}·

4.4 να απαντά σε αιτήματα έγκρισης ή διευκρίνισης εντός {{approval_days}} εργάσιμων ημερών·

4.5 να υπογράψει το Παράρτημα 2 πριν από κάθε έλεγχο ασφάλειας και να εγγυάται ότι έχει δικαίωμα να εγκρίνει τον έλεγχο των συστημάτων που δηλώνει·

4.6 να εξασφαλίσει τη γραπτή συγκατάθεση τρίτων, όπου συστήματα του εύρους ανήκουν σε αυτούς ή φιλοξενούνται από αυτούς·

4.7 να έχει πρόσφατα αντίγραφα ασφαλείας των συστημάτων που δεν φιλοξενεί ο Πάροχος, πριν από τους ελέγχους·

4.8 να διαθέτει νόμιμες άδειες για το λογισμικό και το περιεχόμενο που εγκαθιστά ή αναρτά·

4.9 να μη χρησιμοποιεί τις Υπηρεσίες για παράνομο περιεχόμενο, ανεπιθύμητη αλληλογραφία, κακόβουλο λογισμικό ή προσβολή δικαιωμάτων τρίτων·

4.10 να φυλάσσει τους κωδικούς του και να ειδοποιεί αμέσως τον Πάροχο για κάθε μη εξουσιοδοτημένη χρήση·

4.11 να αποφασίζει και να υλοποιεί ο ίδιος τις διορθώσεις στα συστήματα που διαχειρίζεται.

4.12 Αν ο Πελάτης καθυστερεί τις παραπάνω υποχρεώσεις, οι προθεσμίες του Παρόχου παρατείνονται αντίστοιχα. Η αμοιβή του Άρθρου 5 παραμένει πληρωτέα κατά τα οριζόμενα σε αυτό.

### Άρθρο 5 – Αμοιβή και τρόπος πληρωμής

5.1 Η ετήσια αμοιβή για το σύνολο των Υπηρεσιών, για τη διάρκεια δώδεκα (12) μηνών του Άρθρου 6.1, ορίζεται σε {{fee_net}} €, πλέον ΦΠΑ {{vat_rate}}% ποσού {{fee_vat}} €, δηλαδή συνολικά {{fee_total}} €.

5.2 Η αμοιβή κατανέμεται ως εξής (καθαρές αξίες): Hosting {{split_hosting}} €, Security Assessment {{split_security}} €, Consulting {{split_consulting}} €. Η ανάλυση ανά υπηρεσία περιέχεται στο Παράρτημα 4.

5.3 Η αμοιβή καταβάλλεται εφάπαξ. Ο Πάροχος εκδίδει ένα τιμολόγιο για το συνολικό ποσό του Άρθρου 5.1 κατά την Ημερομηνία Έναρξης. Δεν εκδίδονται άλλα τιμολόγια για την αμοιβή κατά τη διάρκεια της Σύμβασης.

5.4 Το τιμολόγιο εξοφλείται εντός {{pay_days}} ημερών από την παραλαβή του, με κατάθεση στον λογαριασμό του Παρόχου: Τράπεζα {{bank}}, IBAN {{iban}}.

5.5 Ο ΦΠΑ υπολογίζεται με τον συντελεστή που ισχύει κατά την τιμολόγηση. Αν, λόγω έδρας ή ιδιότητας του Πελάτη, ο νόμος προβλέπει απαλλαγή ή αντίστροφη επιβάρυνση, εφαρμόζεται η αντίστοιχη ρύθμιση και προσαρμόζεται το πληρωτέο ποσό.

5.6 Σε περίπτωση καθυστέρησης πληρωμής οφείλεται, χωρίς όχληση, ο νόμιμος τόκος υπερημερίας και η αποζημίωση για έξοδα είσπραξης που προβλέπει ο ν. 4152/2013 (παράγραφος Ζ) για τις εμπορικές συναλλαγές.

5.7 Αν το τιμολόγιο παραμένει ανεξόφλητο, ο Πάροχος μπορεί να αναστείλει τις Υπηρεσίες, αφού προειδοποιήσει γραπτώς τον Πελάτη και παρέλθουν {{suspend_days}} ημέρες χωρίς πληρωμή. Κατά την αναστολή δεν διαγράφονται δεδομένα του Πελάτη.

5.8 Τα τιμολόγια εκδίδονται και διαβιβάζονται ηλεκτρονικά κατά την ισχύουσα νομοθεσία (ηλεκτρονική τιμολόγηση και πλατφόρμα myDATA της ΑΑΔΕ). Κάθε τιμολόγιο αναγράφει τον αριθμό της Σύμβασης και, αν ο Πελάτης το ζητήσει, τον αριθμό της εντολής αγοράς του. Στοιχεία τιμολόγησης του Πελάτη: {{cli_billing}}.

5.9 Αν ο νόμος επιβάλλει παρακράτηση φόρου επί της αμοιβής, ο Πελάτης τη διενεργεί και χορηγεί στον Πάροχο τη σχετική βεβαίωση.

### Άρθρο 6 – Διάρκεια και λήξη

6.1 Η Σύμβαση ισχύει από την {{start_date}} (η «Ημερομηνία Έναρξης») για δώδεκα (12) μήνες. Η αμοιβή του Άρθρου 5 καλύπτει μόνο αυτή τη διάρκεια.

6.2 Η Σύμβαση ανανεώνεται μόνο με νέα γραπτή συμφωνία, που ορίζει και τη νέα αμοιβή.

6.3 Κάθε μέρος μπορεί να καταγγείλει τη Σύμβαση για σπουδαίο λόγο, ιδίως αν το άλλο μέρος παραβεί ουσιώδη όρο και δεν επανορθώσει εντός {{cure_days}} ημερών από γραπτή ειδοποίηση.

6.4 Σε πρόωρη λήξη, ο Πελάτης οφείλει την αμοιβή για τις Υπηρεσίες που παρασχέθηκαν έως τότε, με βάση την κατανομή του Άρθρου 5.2 ή, αν αυτή δεν έχει συμπληρωθεί, κατ’ αναλογία του χρόνου ισχύος της Σύμβασης προς τους δώδεκα (12) μήνες. Ποσά που προκαταβλήθηκαν για Υπηρεσίες που δεν παρασχέθηκαν επιστρέφονται, μαζί με τον αναλογούντα ΦΠΑ, με έκδοση πιστωτικού τιμολογίου, εντός {{refund_days}} ημερών από τη λήξη. Αξιώσεις αποζημίωσης δεν θίγονται.

6.5 Για {{data_days}} ημέρες μετά τη λήξη, ο Πάροχος διαθέτει στον Πελάτη τα δεδομένα του σε κοινώς χρησιμοποιούμενη μορφή. Έπειτα τα διαγράφει οριστικά, εκτός αν ο νόμος επιβάλλει τη διατήρησή τους.

### Άρθρο 7 – Εμπιστευτικότητα

7.1 Κάθε μέρος τηρεί εμπιστευτικές τις μη δημόσιες πληροφορίες του άλλου, τις χρησιμοποιεί μόνο για την εκτέλεση της Σύμβασης και τις γνωστοποιεί μόνο σε όσους τις χρειάζονται και δεσμεύονται αντίστοιχα.

7.2 Τα ευρήματα και οι εκθέσεις ασφάλειας θεωρούνται πάντοτε εμπιστευτικά.

7.3 Εξαιρούνται πληροφορίες που είναι ή γίνονται δημόσιες χωρίς υπαιτιότητα του λήπτη, που ο λήπτης κατείχε ήδη νόμιμα, ή που πρέπει να γνωστοποιηθούν βάσει νόμου.

7.4 Η υποχρέωση ισχύει για {{conf_years}} έτη μετά τη λήξη.

### Άρθρο 8 – Προσωπικά δεδομένα

Τα μέρη τηρούν τον Κανονισμό (ΕΕ) 2016/679 (GDPR) και τον ν. 4624/2019. Όπου ο Πάροχος επεξεργάζεται προσωπικά δεδομένα για λογαριασμό του Πελάτη, ο Πελάτης είναι υπεύθυνος επεξεργασίας, ο Πάροχος εκτελών την επεξεργασία, και εφαρμόζεται το Παράρτημα 3.

### Άρθρο 9 – Πνευματική ιδιοκτησία

9.1 Ο Πελάτης διατηρεί κάθε δικαίωμα στα δεδομένα, στο περιεχόμενο και στα συστήματά του.

9.2 Με την καταβολή της αμοιβής που αντιστοιχεί σε αυτά, ο Πελάτης αποκτά δικαίωμα χρήσης, χωρίς χρονικό περιορισμό, των εκθέσεων και των λοιπών Παραδοτέων για τους εσωτερικούς του σκοπούς.

9.3 Ο Πάροχος διατηρεί τα δικαιώματά του σε μεθοδολογίες, εργαλεία, πρότυπα και κώδικα που προϋπήρχαν ή έχουν γενική χρήση.

### Άρθρο 10 – Ευθύνη

10.1 Η αξιολόγηση ασφάλειας αποτυπώνει την κατάσταση κατά τον χρόνο του ελέγχου. Ο Πάροχος δεν εγγυάται ότι εντοπίζονται όλες οι ευπάθειες ούτε ότι αποκλείεται μελλοντικό περιστατικό.

10.2 Η συνολική ευθύνη κάθε μέρους από τη Σύμβαση περιορίζεται στο ποσό των {{cap}} €. Ο περιορισμός δεν αφορά την υποχρέωση πληρωμής της αμοιβής ούτε την επιστροφή προκαταβληθέντων ποσών κατά το Άρθρο 6.4.

10.3 Κανένα μέρος δεν ευθύνεται για διαφυγόντα κέρδη ή έμμεση ζημία.

10.4 Οι περιορισμοί αυτού του άρθρου δεν ισχύουν για δόλο ή βαριά αμέλεια, ούτε όπου ο νόμος δεν επιτρέπει περιορισμό της ευθύνης.

10.5 Ο Πελάτης αποζημιώνει τον Πάροχο για αξιώσεις τρίτων που προκύπτουν από ανακριβή δήλωση ή ελλιπή εξουσιοδότηση κατά τα Άρθρα 4.5 και 4.6.

### Άρθρο 11 – Ανωτέρα βία

Κανένα μέρος δεν ευθύνεται για αδυναμία εκπλήρωσης λόγω γεγονότος εκτός του εύλογου ελέγχου του, εφόσον ειδοποιήσει αμέσως το άλλο. Αν το γεγονός διαρκέσει πάνω από {{fm_days}} ημέρες, κάθε μέρος μπορεί να καταγγείλει τη Σύμβαση. Η ανωτέρα βία δεν αναστέλλει την πληρωμή Υπηρεσιών που έχουν ήδη παρασχεθεί.

### Άρθρο 12 – Τελικές διατάξεις

12.1 Η Σύμβαση διέπεται από το ελληνικό δίκαιο. Αρμόδια ορίζονται τα δικαστήρια {{courts}}.

12.2 Ο Πάροχος είναι ανεξάρτητος συνεργάτης. Η Σύμβαση δεν δημιουργεί σχέση εργασίας ή εταιρείας.

12.3 Κάθε τροποποίηση της Σύμβασης γίνεται γραπτώς και υπογράφεται από τα δύο μέρη, εκτός από τις πρόσθετες εργασίες του Άρθρου 2.5.

12.4 Κανένα μέρος δεν μεταβιβάζει τη Σύμβαση χωρίς γραπτή συναίνεση του άλλου.

12.5 Αν όρος κριθεί άκυρος, οι υπόλοιποι παραμένουν σε ισχύ.

12.6 Οι ειδοποιήσεις αποστέλλονται στα email των συμβαλλομένων. Η καταγγελία αποστέλλεται και με {{notice_form}}.

12.7 Η Σύμβαση συντάσσεται στα ελληνικά, με αγγλική μετάφραση σε χωριστό έγγραφο που υπογράφεται μαζί με το ελληνικό κείμενο. Τα δύο κείμενα αποτελούν μία και την αυτή σύμβαση. Σε περίπτωση διαφοράς υπερισχύει το ελληνικό κείμενο.

12.8 Κάθε κείμενο της Σύμβασης υπογράφεται σε δύο (2) πρωτότυπα ή με εγκεκριμένη ηλεκτρονική υπογραφή.

12.9 Συνδεδεμένα μέρη. Τα μέρη δηλώνουν ότι είναι συνδεδεμένα πρόσωπα κατά την έννοια του άρθρου 2 του ν. 4172/2013. Η αμοιβή και οι όροι πληρωμής της έχουν καθοριστεί σύμφωνα με την αρχή των ίσων αποστάσεων (άρθρο 50 του ν. 4172/2013), δηλαδή όπως θα συμφωνούνταν μεταξύ ανεξάρτητων μερών. Κάθε μέρος τηρεί τα στοιχεία τεκμηρίωσης που απαιτούν για τις ενδοομιλικές συναλλαγές οι διατάξεις του Κώδικα Φορολογικής Διαδικασίας, όπως εκάστοτε ισχύουν, όπου εφαρμόζονται, και τα θέτει στη διάθεση του άλλου μέρους όταν του ζητηθούν.

12.10 Η Σύμβαση, μαζί με τα Παραρτήματά της, το Παράρτημα 2 όπως υπογράφεται πριν από κάθε έλεγχο και τις γραπτές συμφωνίες για πρόσθετες εργασίες του Άρθρου 2.5, αποτελεί την πλήρη συμφωνία των μερών για το αντικείμενό της και αντικαθιστά κάθε προηγούμενη προφορική ή γραπτή συμφωνία.

12.11 Η μη άσκηση ή η καθυστέρηση άσκησης δικαιώματος από ένα μέρος δεν συνιστά παραίτηση από αυτό.

Σε πίστωση των ανωτέρω, η Σύμβαση υπογράφεται από τους νόμιμους εκπροσώπους των μερών, όπως ορίζει το Άρθρο 12.8.

| Για τον Πάροχο | Για τον Πελάτη |
| --- | --- |
| {{prov_trade}} | {{cli_name}} |
| Όνομα: {{prov_rep_name}} | Όνομα: {{cli_rep_name}} |
| Ιδιότητα: {{prov_rep_role}} | Ιδιότητα: {{cli_rep_role}} |
| Υπογραφή / σφραγίδα: | Υπογραφή / σφραγίδα: |
| Ημερομηνία: | Ημερομηνία: |

### Παράρτημα 1 – Επίπεδα εξυπηρέτησης (SLA)

Στόχος μηνιαίας διαθεσιμότητας hosting: {{sla}}%, εκτός προγραμματισμένης συντήρησης, ανωτέρας βίας και αιτιών που οφείλονται στον Πελάτη. Ώρες υποστήριξης: κρίσιμα περιστατικά 24 ώρες την ημέρα, 7 ημέρες την εβδομάδα· λοιπά αιτήματα {{support_hours}}.

| Προτεραιότητα | Περιγραφή | Πρώτη απόκριση | Στόχος αποκατάστασης |
| --- | --- | --- | --- |
| Κρίσιμη | Πλήρης διακοπή λειτουργίας | {{resp_crit_first}} | {{resp_crit_fix}} |
| Υψηλή | Σοβαρή υποβάθμιση λειτουργίας | {{resp_high_first}} | {{resp_high_fix}} |
| Κανονική | Μικρό πρόβλημα ή αίτημα | {{resp_norm_first}} | {{resp_norm_fix}} |

Αν η διαθεσιμότητα ενός μήνα πέσει κάτω από τον στόχο, ο Πελάτης δικαιούται πίστωση {{credit_pct}}% της μηνιαίας αναλογίας της αμοιβής hosting, εφόσον τη ζητήσει εντός {{credit_days}} ημερών. Η πίστωση συμψηφίζεται με το επόμενο τιμολόγιο ή, αν δεν εκδίδεται επόμενο τιμολόγιο, με έκδοση πιστωτικού τιμολογίου και επιστροφή του ποσού εντός {{refund_days}} ημερών.

### Παράρτημα 2 – Εξουσιοδότηση ελέγχου ασφάλειας

Ο Πελάτης εξουσιοδοτεί ρητά τον Πάροχο να διενεργήσει τους παρακάτω ελέγχους:

| Στοιχείο | Συμπληρώνεται από τα μέρη |
| --- | --- |
| Συστήματα εντός εύρους (IP, domains, εφαρμογές) | {{blank}} |
| Συστήματα εκτός εύρους | {{blank}} |
| Περίοδος και ώρες ελέγχου | {{blank}} |
| Επιτρεπόμενες μέθοδοι | {{blank}} |
| Απαγορευμένες μέθοδοι | Επιθέσεις άρνησης υπηρεσίας (DoS), κοινωνική μηχανική, {{blank}} |
| Διευθύνσεις IP του Παρόχου | {{blank}} |
| Επαφή έκτακτης ανάγκης Πελάτη | {{cli_emergency}} |
| Τρίτοι που έχουν συναινέσει | {{blank}} |

Ο Πελάτης μπορεί να ζητήσει οποτεδήποτε την άμεση διακοπή των ελέγχων.

Υπογραφή νόμιμου εκπροσώπου Πελάτη: \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ Ημερομηνία: \_\_\_\_\_\_\_\_\_\_\_\_

### Παράρτημα 3 – Επεξεργασία προσωπικών δεδομένων (άρθρο 28 GDPR)

| Στοιχείο | Περιγραφή |
| --- | --- |
| Σκοπός και φύση | Φιλοξενία, αντίγραφα ασφαλείας, τεχνική υποστήριξη και έλεγχος ασφάλειας |
| Διάρκεια | Όσο ισχύει η Σύμβαση, πλέον της περιόδου του Άρθρου 6.5 |
| Κατηγορίες υποκειμένων | {{data_subjects}} |
| Είδη δεδομένων | {{data_types}} |
| Εγκεκριμένοι υπεργολάβοι | {{subprocessors}} |

Ο Πάροχος:

- επεξεργάζεται τα δεδομένα μόνο με καταγεγραμμένες εντολές του Πελάτη, και για διαβιβάσεις εκτός ΕΟΧ, εκτός αν τον υποχρεώνει ο νόμος, οπότε ενημερώνει πρώτα τον Πελάτη όπου αυτό επιτρέπεται·
- δεσμεύει με εμπιστευτικότητα όσους έχουν πρόσβαση·
- εφαρμόζει τα μέτρα ασφάλειας του άρθρου 32 GDPR·
- ενημερώνει τον Πελάτη {{subproc_days}} ημέρες πριν προσθέσει ή αντικαταστήσει υπεργολάβο, ώστε ο Πελάτης να μπορεί να αντιταχθεί, επιβάλλει στον υπεργολάβο τις ίδιες υποχρεώσεις και παραμένει υπεύθυνος για αυτόν·
- συνδράμει τον Πελάτη στα αιτήματα υποκειμένων και στις υποχρεώσεις των άρθρων 32–36 GDPR·
- γνωστοποιεί στον Πελάτη κάθε παραβίαση δεδομένων χωρίς αδικαιολόγητη καθυστέρηση και το αργότερο εντός {{breach_hours}} ωρών αφότου την αντιληφθεί·
- διαγράφει ή επιστρέφει τα δεδομένα στη λήξη, κατ’ επιλογή του Πελάτη, εκτός αν ο νόμος απαιτεί τη διατήρησή τους·
- παρέχει τις πληροφορίες που αποδεικνύουν τη συμμόρφωσή του, επιτρέπει ελέγχους από τον Πελάτη ή εντεταλμένο ελεγκτή και συμβάλλει σε αυτούς·
- ενημερώνει αμέσως τον Πελάτη, αν θεωρεί ότι εντολή του παραβιάζει τη νομοθεσία προστασίας δεδομένων.

### Παράρτημα 4 – Ανάλυση αμοιβής

Ο πίνακας αναλύει ανά υπηρεσία την ετήσια αμοιβή του Άρθρου 5.1. Οι τιμές είναι καθαρές, χωρίς ΦΠΑ.

{{services_table}}

Το άθροισμα των ποσών κάθε κατηγορίας ισούται με το αντίστοιχο ποσό του Άρθρου 5.2. Η ανάλυση δεν μεταβάλλει τον τρόπο πληρωμής του Άρθρου 5.3 ούτε το αντικείμενο των Υπηρεσιών του Άρθρου 2. Ποσότητες που δεν χρησιμοποιούνται δεν μειώνουν την αμοιβή, με την επιφύλαξη του Άρθρου 6.4. Πρόσθετες εργασίες χρεώνονται κατά το Άρθρο 2.5.

## Part B – English text

{{sign_place}}, on {{sign_date}}, between:

**(a)** the limited partnership {{prov_trade}} {{prov_reg_name}}, with its registered office at {{prov_address}}, VAT No. {{prov_afm}}, Tax Office {{prov_doy}}, GEMI No. {{prov_gemi}}, email {{prov_email}}, legally represented by {{prov_rep_name}}, {{prov_rep_role}} (the “**Provider**”), and

**(b)** the company {{cli_name}}, with its registered office at {{cli_address}}, VAT No. {{cli_afm}}, Tax Office {{cli_doy}}, GEMI No. {{cli_gemi}}, email {{cli_email}}, legally represented by {{cli_rep_name}}, {{cli_rep_role}} (the “**Client**”),

Whereas:

(A) The Provider provides hosting, security and IT consulting services and has the necessary expertise and infrastructure.

(B) The Client wishes to engage the Provider for the Services under this Agreement.

(C) The parties are related parties and agree that their dealings are governed by terms that would apply between independent parties (Article 12.9).

the following has been agreed and mutually accepted:

### Article 1 – Definitions and subject matter

1.1 Definitions. In this Agreement the following terms have these meanings:

- “**Agreement**”: this document together with its Annexes.
- “**Services**”: the services described in Article 2.
- “**Deliverables**”: the reports, plans and any other documents the Provider delivers in performing this Agreement.
- “**business day**”: any day from Monday to Friday, other than a public holiday in Greece.
- “**Start Date**”: the date set in Article 6.1.

1.2 The Provider shall provide the Client with (a) hosting, (b) security assessment and (c) IT consulting services, as described in Article 2.

1.3 Annexes 1 (Service levels), 2 (Security testing authorisation), 3 (Personal data processing) and 4 (Fee breakdown) form an integral part of this Agreement. If they conflict with the main text, the main text prevails, except on personal data matters, where Annex 3 prevails.

### Article 2 – Detailed description of the Services

**2.1 Hosting**

- Provision of a hosting environment for the following systems: {{hosted_systems}}.
- Resources: {{res_vcpu}} vCPU, {{res_ram}} GB RAM, {{res_storage}} GB storage, {{res_traffic}} TB monthly traffic.
- Data location: {{data_location}}, within the European Union.
- Initial installation, configuration and migration of the Client’s existing systems.
- Operational monitoring and installation of security updates on the operating system and platform.
- Backups {{backup_freq}}, retained for {{backup_days}} days, with a restore test every {{restore_every}}.
- Technical support and service levels in accordance with Annex 1.

**2.2 Security assessment**

- Definition of the scope and rules of engagement, in accordance with Annex 2.
- Vulnerability testing of the in-scope systems and validation of findings.
{{?pentest}}- Penetration test: {{pentest_scope}}.
- Review of configurations, access rights and backup policies.
- Written report with a management summary, findings by risk rating and remediation recommendations.
- Presentation of findings and {{retests}} within {{retest_days}} days of delivery of the report.

**2.3 Consulting**

- Advice on architecture, infrastructure, cloud, automation and information system security.
- Assessment of the current state and a written, prioritised improvement plan.
- Support in evaluating suppliers and technical solutions.
- A progress meeting every {{meeting_every}}.
- Up to {{consult_hours}} consulting hours in total. Unused hours {{carry_over}} after the Agreement ends.

2.4 Out of scope. Unless agreed in writing, the following are not included: software development, third-party licences, supply of equipment, implementation of fixes recommended in the security report on systems not managed by the Provider, and travel expenses.

2.5 Changes. Additional work is carried out only after written acceptance (including by email) of its description, cost and timing. Rate for additional work: €{{hourly_rate}} per hour, plus VAT.

2.6 Independence of the assessment. The Client acknowledges that the Provider is a related party of the Client (Article 12.9) and hosts systems that may fall within the scope of the assessment. For these reasons, the assessment is not an independent third-party audit, and the Client may commission an independent audit at its own expense.

### Article 3 – Obligations of the Provider

The Provider shall:

3.1 provide the Services with the care and skill of an experienced professional in the field;

3.2 assign suitably qualified staff and appoint a contact person: {{prov_contact}};

3.3 meet the service levels set out in Annex 1;

3.4 apply appropriate technical and organisational measures to protect the Client’s systems and data;

3.5 take and test backups as set out in Article 2.1;

3.6 notify the Client of scheduled maintenance at least {{maint_notice}} in advance;

3.7 inform the Client of any security incident affecting it without undue delay and no later than {{incident_hours}} hours after becoming aware of it;

3.8 carry out security testing only on the systems, at the times and by the methods approved in Annex 2;

3.9 report any critical vulnerability immediately, without waiting for the final report;

3.10 deliver the assessment report within {{report_days}} business days of completion of testing;

3.11 be liable for its subcontractors as for its own acts;

3.12 on termination, hand over the Client’s data in accordance with Article 6.5.

### Article 4 – Obligations of the Client

The Client shall:

4.1 pay the fee and VAT on time in accordance with Article 5;

4.2 provide in good time the information, access and approvals the Provider needs;

4.3 appoint a contact person with decision-making authority: {{cli_contact}};

4.4 respond to requests for approval or clarification within {{approval_days}} business days;

4.5 sign Annex 2 before any security testing and warrant that it is entitled to authorise testing of the systems it declares;

4.6 obtain the written consent of third parties where in-scope systems are owned or hosted by them;

4.7 hold recent backups of systems not hosted by the Provider before testing begins;

4.8 hold valid licences for the software and content it installs or uploads;

4.9 not use the Services for unlawful content, unsolicited communications, malware or infringement of third-party rights;

4.10 safeguard its credentials and notify the Provider immediately of any unauthorised use;

4.11 decide on and implement fixes itself on the systems it manages.

4.12 If the Client delays in meeting the above obligations, the Provider’s deadlines are extended accordingly. The fee under Article 5 remains payable as set out there.

### Article 5 – Fee and payment

5.1 The annual fee for all the Services, for the twelve (12) month term under Article 6.1, is €{{fee_net}}, plus {{vat_rate}}% VAT of €{{fee_vat}}, i.e. €{{fee_total}} in total.

5.2 The fee is allocated as follows (net amounts): Hosting €{{split_hosting}}, Security assessment €{{split_security}}, Consulting €{{split_consulting}}. The breakdown by service is set out in Annex 4.

5.3 The fee is payable in a single payment. The Provider issues one invoice for the full amount under Article 5.1 on the Start Date. No further invoices for the fee are issued during the term.

5.4 The invoice is payable within {{pay_days}} days of receipt, by transfer to the Provider’s account: Bank {{bank}}, IBAN {{iban}}.

5.5 VAT is calculated at the rate in force on invoicing. If, because of the Client’s place of establishment or status, the law provides for an exemption or reverse charge, that treatment applies and the amount payable is adjusted.

5.6 In the event of late payment, statutory default interest and the compensation for recovery costs provided for commercial transactions by Greek Law 4152/2013 (paragraph Z) are due without prior notice.

5.7 If the invoice remains unpaid, the Provider may suspend the Services after giving the Client written warning and once {{suspend_days}} days have passed without payment. No Client data is deleted during suspension.

5.8 Invoices are issued and transmitted electronically in accordance with the law in force (electronic invoicing and the AADE myDATA platform). Each invoice states the Agreement number and, if the Client so requests, its purchase order number. Client billing details: {{cli_billing}}.

5.9 If the law requires tax to be withheld from the fee, the Client withholds it and issues the corresponding certificate to the Provider.

### Article 6 – Term and termination

6.1 This Agreement is effective from {{start_date}} (the “Start Date”) for twelve (12) months. The fee under Article 5 covers this term only.

6.2 The Agreement is renewed only by a new written agreement, which shall also set the new fee.

6.3 Either party may terminate the Agreement for good cause, in particular if the other party breaches a material term and fails to remedy the breach within {{cure_days}} days of written notice.

6.4 On early termination, the Client owes the fee for Services provided up to that point, based on the allocation in Article 5.2 or, if that allocation has not been completed, pro rata to the time the Agreement was in force out of twelve (12) months. Amounts prepaid for Services not provided are refunded, with the VAT on them, by a credit note within {{refund_days}} days of termination. Claims for damages are unaffected.

6.5 For {{data_days}} days after termination, the Provider shall make the Client’s data available to it in a commonly used format. It shall then permanently delete the data, unless the law requires its retention.

### Article 7 – Confidentiality

7.1 Each party shall keep the other’s non-public information confidential, use it only to perform this Agreement, and disclose it only to persons who need it and are bound by equivalent duties.

7.2 Security findings and reports are always deemed confidential.

7.3 This does not apply to information that is or becomes public through no fault of the recipient, that the recipient already lawfully held, or that must be disclosed by law.

7.4 This obligation continues for {{conf_years}} years after termination.

### Article 8 – Personal data

The parties shall comply with Regulation (EU) 2016/679 (GDPR) and Greek Law 4624/2019. Where the Provider processes personal data on the Client’s behalf, the Client is the controller, the Provider is the processor, and Annex 3 applies.

### Article 9 – Intellectual property

9.1 The Client retains all rights in its data, content and systems.

9.2 On payment of the fee attributable to them, the Client acquires the right to use the reports and other Deliverables for its internal purposes, without limit in time.

9.3 The Provider retains its rights in methodologies, tools, templates and code that pre-existed or are of general use.

### Article 10 – Liability

10.1 The security assessment reflects the position at the time of testing. The Provider does not warrant that all vulnerabilities will be identified or that future incidents are excluded.

10.2 Each party’s total liability under this Agreement is limited to €{{cap}}. This limit does not apply to the obligation to pay the fee or to the refund of prepaid amounts under Article 6.4.

10.3 Neither party is liable for loss of profit or indirect damage.

10.4 The limitations in this Article do not apply to wilful misconduct or gross negligence, or where the law does not permit liability to be limited.

10.5 The Client shall indemnify the Provider against third-party claims arising from an inaccurate declaration or insufficient authorisation under Articles 4.5 and 4.6.

### Article 11 – Force majeure

Neither party is liable for failure to perform due to an event beyond its reasonable control, provided it notifies the other immediately. If the event lasts more than {{fm_days}} days, either party may terminate the Agreement. Force majeure does not suspend payment for Services already provided.

### Article 12 – Final provisions

12.1 This Agreement is governed by Greek law. The courts of {{courts}} have jurisdiction.

12.2 The Provider is an independent contractor. This Agreement creates no employment relationship or partnership.

12.3 Any amendment to this Agreement must be in writing and signed by both parties, except for additional work under Article 2.5.

12.4 Neither party may assign this Agreement without the other’s written consent.

12.5 If any term is held invalid, the remaining terms stay in force.

12.6 Notices are sent to the parties’ email addresses. Notice of termination is also sent by {{notice_form}}.

12.7 This Agreement is drawn up in Greek, with an English translation in a separate document signed together with the Greek text. The two texts constitute one and the same agreement. In the event of a discrepancy, the Greek text prevails.

12.8 Each text of this Agreement is signed in two (2) originals or by qualified electronic signature.

12.9 Related parties. The parties declare that they are related persons within the meaning of Article 2 of Greek Law 4172/2013. The fee and its payment terms have been set in line with the arm’s-length principle (Article 50 of Law 4172/2013), i.e. as it would be agreed between independent parties. Each party keeps the documentation required for intra-group transactions by the Greek Tax Procedure Code, as in force from time to time, where applicable, and makes it available to the other party on request.

12.10 This Agreement, together with its Annexes, Annex 2 as signed before each test and the written agreements on additional work under Article 2.5, constitutes the entire agreement of the parties on its subject matter and supersedes any prior oral or written agreement.

12.11 A party’s failure or delay in exercising a right does not constitute a waiver of it.

In witness whereof, this Agreement is signed by the legal representatives of the parties, as provided in Article 12.8.

| For the Provider | For the Client |
| --- | --- |
| {{prov_trade}} | {{cli_name}} |
| Name: {{prov_rep_name}} | Name: {{cli_rep_name}} |
| Capacity: {{prov_rep_role}} | Capacity: {{cli_rep_role}} |
| Signature / stamp: | Signature / stamp: |
| Date: | Date: |

### Annex 1 – Service levels (SLA)

Monthly hosting availability target: {{sla}}%, excluding scheduled maintenance, force majeure and causes attributable to the Client. Support hours: critical incidents 24 hours a day, 7 days a week; other requests {{support_hours}}.

| Priority | Description | First response | Restoration target |
| --- | --- | --- | --- |
| Critical | Complete outage | {{resp_crit_first}} | {{resp_crit_fix}} |
| High | Serious degradation | {{resp_high_first}} | {{resp_high_fix}} |
| Normal | Minor issue or request | {{resp_norm_first}} | {{resp_norm_fix}} |

If availability in a given month falls below the target, the Client is entitled to a credit of {{credit_pct}}% of the monthly share of the hosting fee, provided it claims the credit within {{credit_days}} days. The credit is set off against the next invoice or, if no further invoice is issued, settled by a credit note and the amount refunded within {{refund_days}} days.

### Annex 2 – Security testing authorisation

The Client expressly authorises the Provider to carry out the following testing:

| Item | To be completed by the parties |
| --- | --- |
| In-scope systems (IPs, domains, applications) | {{blank}} |
| Out-of-scope systems | {{blank}} |
| Testing period and hours | {{blank}} |
| Permitted methods | {{blank}} |
| Prohibited methods | Denial-of-service (DoS) attacks, social engineering, {{blank}} |
| Provider’s IP addresses | {{blank}} |
| Client’s emergency contact | {{cli_emergency}} |
| Third parties that have consented | {{blank}} |

The Client may request the immediate cessation of testing at any time.

Signature of the Client’s legal representative: \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ Date: \_\_\_\_\_\_\_\_\_\_\_\_

### Annex 3 – Personal data processing (Article 28 GDPR)

| Item | Description |
| --- | --- |
| Purpose and nature | Hosting, backups, technical support and security testing |
| Duration | The term of the Agreement, plus the period under Article 6.5 |
| Categories of data subjects | {{data_subjects}} |
| Types of data | {{data_types}} |
| Approved sub-processors | {{subprocessors}} |

The Provider shall:

- process the data only on the Client’s documented instructions, including for transfers outside the EEA, unless required by law, in which case it shall first inform the Client where permitted;
- bind everyone with access to confidentiality;
- apply the security measures required by Article 32 GDPR;
- inform the Client {{subproc_days}} days before adding or replacing a sub-processor, so that the Client may object; impose on each sub-processor the same obligations as under this Annex; and remain liable to the Client for each sub-processor;
- assist the Client with data subject requests and with its obligations under Articles 32–36 GDPR;
- notify the Client of any personal data breach without undue delay and no later than {{breach_hours}} hours after becoming aware of it;
- delete or return the data on termination, at the Client’s choice, unless the law requires its retention;
- provide the information demonstrating its compliance, and allow and contribute to audits by the Client or an appointed auditor;
- inform the Client immediately if it considers that an instruction infringes data protection law.

### Annex 4 – Fee breakdown

This table breaks down the annual fee under Article 5.1 by service. Prices are net of VAT.

{{services_table}}

The amounts of each category add up to the corresponding amount in Article 5.2. This breakdown does not change the payment terms of Article 5.3 or the scope of the Services under Article 2. Unused quantities do not reduce the fee, without prejudice to Article 6.4. Additional work is charged in accordance with Article 2.5.
