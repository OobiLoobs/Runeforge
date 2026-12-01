# The Architect's Guild

**Runeforge · Spring Boot expedition · preparation for WGU D287**

You have learned to write spells that do one thing reliably. Now the guild has a harder problem: its quartermaster needs a web-based supply ledger. Adventurers must browse items, add new supplies, correct their quantities, and reserve or purchase stock without violating the guild's rules. The application must explain failures instead of losing data.

This expedition is an original practice project, not the WGU performance assessment or a solution to it. Follow your actual assessment rubric and provided starter when you enroll in D287. Here you will build the features yourself, one stage at a time. Runeforge v0.2.1 supports single-file Java exercises only; this expedition runs in a real Java IDE outside the in-app editor. The three Architect's Guild quests in the campaign introduce the concepts but do not replace this project. No automatic XP is awarded for external milestones.

## Your workspace

Use the independent Maven project at `expeditions/architects-guild`. It contains a Spring Boot application class, a single welcome controller, a Thymeleaf template, CSS and a smoke test. It deliberately does not implement the inventory. Use Java 21. The POM pins Spring Boot 3.5.16, chosen as a Boot 3.x learning baseline with the Jakarta namespace. Maven must download dependencies; no dependencies or wrapper binaries are bundled. If you prefer, generate a project with Spring Initializr (https://start.spring.io), Maven, Java 21, a supported stable Boot 3.x version, and Spring Web, Thymeleaf, Spring Data JPA, Validation and H2. If your actual course uses a different version, use that course's version for its project. Boot 2 uses many `javax.*` APIs that Boot 3 migrated to `jakarta.*`; do not mix imports blindly.

Open the expedition directory as its own Maven project in IntelliJ or another IDE. In a terminal in that directory, run:

```sh
java -version
mvn -version
mvn test
mvn spring-boot:run
```

If Maven is not installed, use your IDE's Maven tool window to run `test` and `spring-boot:run`, or install Maven following its official instructions. Open http://127.0.0.1:8080. This server is independent of Runeforge (ports 4200 and 3000). Stop it with Ctrl+C. The starter has not been built against its external dependencies here; verify the smoke test before proceeding. Don't continue until you can explain what made the first page appear.

## Milestone 1 — Awaken the application (framework and build system)

**Story.** The guildhall has a sign over its door, but no clerk. Before building features, map the structure of the application.

A library provides operations that your code calls. A framework also controls significant parts of application flow and calls your code at the appropriate moments. Think about Angular: you describe a component and its metadata; Angular constructs it and drives its lifecycle. Spring uses inversion of control in a similar broad sense, but on the Java server. Your code describes application components and behavior; the Spring container assembles and manages them.

Spring Framework provides things such as dependency injection and MVC. Spring Boot builds on Spring with conventions, starters, auto-configuration and an embedded server. Boot is not a different Java language. `@SpringBootApplication` combines configuration, component scanning and auto-configuration. Component scanning normally starts in the package containing the application class and descends through subpackages. Put your components under `com.runeforge.guildhall` so they can be discovered.

Maven uses `pom.xml` to identify the project and dependencies. The Spring Boot parent manages compatible dependency versions; starters bring groups of libraries together. `mvn test` compiles code and runs tests. `mvn package` builds an artifact, usually a JAR. `mvn spring-boot:run` launches the application. A package is a Java namespace; a Maven artifact is a build output or dependency. These are different concepts.

**Quest.** Inspect the POM, application class, controller and template. Change the title and introduce a second welcome page at `/about`. Make the second page use its own template. Run the smoke test and update it only if your intentional changes alter its expectation. Add a test for the new route. Explain why changing the controller return value to a nonexistent template name causes an error even though Java compilation succeeds.

**Acceptance.** Both URLs load; the tests pass; you can explain startup, component scanning and template resolution. Commit as `feat: awaken guildhall` in the expedition's development branch or your own separate practice repo.

**Think about it.** Why isn't calling the controller's Java method from a main method enough to launch an HTTP server? Which component has responsibility for listening on a network port? Spring Boot starts and configures an embedded web server; Spring MVC dispatches its requests to your controller.

## Milestone 2 — Separate the guild's responsibilities (domain, service and DI)

**Story.** One clerk cannot manage the display, business rules and stock records independently. Create an object model that keeps those responsibilities clear.

Design a class `Supply` with a name, identifier and current quantity. Initially, use ordinary Java and no JPA annotations. Decide which values should be mutable. Define what constitutes a valid name and a valid quantity. An object representing inventory should never casually drift into an invalid state. A service coordinates a use case such as listing items or reserving stock. A repository is responsible for retrieving and storing them. A controller handles HTTP details. The controller should not hold the only copy of inventory state or contain all business logic.

An unrelated example:

```java
public interface BookLookup {
    boolean exists(String isbn);
}

public class LendingService {
    private final BookLookup books;

    public LendingService(BookLookup books) {
        this.books = books;
    }

    public boolean mayBorrow(String isbn) {
        return isbn != null && books.exists(isbn);
    }
}
```

Notice that the service does not construct its own BookLookup. In a plain Java test, pass `isbn -> true` or `isbn -> false`. In Spring, annotate the real service with `@Service` and the implementation with `@Repository` or register it through a configuration method. A single constructor can be used for dependency injection without `@Autowired`. The interface expresses the dependency; the container provides the implementation. If there are multiple beans implementing the interface, you must disambiguate them rather than assume Spring knows your intent.

**Quest.** Create `domain/Supply.java`, `service/SupplyService.java` and an in-memory repository under `repository/`. Use an interface as the service's dependency. Start with three fictional supplies. Build a list operation and a lookup by ID. Use a `Map<Long, Supply>` internally if you like. Write ordinary JUnit tests for the service using an in-memory repository or fake. Only after the plain Java test works should you annotate components and inject the service into a controller.

**Acceptance.** Two service tests run without a Spring server. The controller receives the service through its constructor. You can change the storage implementation without rewriting the service. The repository does not know anything about HTTP or HTML.

**Think about it.** Why is a mutable field on a singleton controller risky? Spring beans are commonly shared across requests; mutable request-specific fields can leak state between callers. Keep per-request values in local variables or method arguments.

## Milestone 3 — Open the stockroom (Spring MVC and Thymeleaf)

**Story.** Visitors need to browse the stock ledger. They should see item names and quantities instead of a Java object dump.

Follow the request: browser sends GET `/supplies`; the embedded server passes it to Spring MVC; Spring locates a `@GetMapping`; the controller calls the service and puts the result into a `Model`; Thymeleaf renders a template into HTML; the browser displays the response. A `@Controller` normally interprets a returned String as a view name. A `@RestController` normally writes the returned value to the response body. This is the reason returning `"supplies"` from a controller can render a template, while returning the same string from a REST controller sends literal text.

Unrelated example:

```java
@GetMapping("/books")
public String books(Model model) {
    model.addAttribute("books", library.list());
    return "books";
}
```

```html
<ul>
    <li th:each="book : ${books}" th:text="${book.title}">Book title</li>
</ul>
```

The controller does not concatenate HTML. The template reads the model attribute named books and renders a list. `th:text` escapes text by default. A JavaBean-style property such as title generally resolves through its getter. A mismatch between the attribute name and template expression produces missing data or a rendering error. Angular renders much of its template in the browser; Thymeleaf generates HTML on the server before the browser receives it. Browser dev tools can show you the actual returned HTML.

**Quest.** Add `GET /supplies`, a template displaying name and quantity, an empty-state message, and navigation between welcome and stock pages. Add `GET /supplies/{id}` for one item with `@PathVariable`. If an ID doesn't exist, return a proper 404 (for example with ResponseStatusException), not a NullPointerException. Keep styles within static assets. Use Runeforge's Twilight Grove palette if you want a cohesive look.

**Acceptance.** List view displays multiple records and an empty message for an empty list. A real ID opens its detail page, a missing ID returns 404. Use browser developer tools to inspect the request and returned HTML. Add MockMvc tests for the list and missing item route.

**Think about it.** What would you change if an Angular client consumed the same supply service? Add a REST controller producing a DTO or JSON response; the business rules and repository need not change.

## Milestone 4 — The first record survives a restart (JPA, repositories and SQL)

**Story.** Until now, closing the guildhall loses its records. The quartermaster needs storage independent of the running application.

JPA defines an object-relational mapping API. Hibernate is a common JPA implementation. Spring Data JPA sits above it and generates repository implementations from interfaces. An entity maps Java fields/properties to database columns; an identifier maps to a primary key. A repository interface extending `JpaRepository<Entity, Long>` provides common operations without you writing a SQL statement for each. SQL is still being executed underneath. Your PostgreSQL knowledge helps you reason about keys, constraints, relationships and transactions; JPA does not make those concepts disappear.

Unrelated example:

```java
@Entity
public class Book {
    @Id @GeneratedValue
    private Long id;
    private String title;
    protected Book() {} // for JPA
    public Book(String title) { this.title = title; }
    public Long getId() { return id; }
    public String getTitle() { return title; }
}

public interface BookRepository extends JpaRepository<Book, Long> {
    List<Book> findByTitleContainingIgnoreCase(String title);
}
```

Imports use `jakarta.persistence.*` in Boot 3. The generated ID is assigned during persistence; do not assume a new unsaved entity already has an ID. A repository method name can express a supported query pattern. You can also use JPQL or native SQL when needed; know which one you're writing. A JPA entity needs a no-argument constructor accessible to the provider, typically protected or public. Avoid relying on lazy-loading after a transaction is closed; the starter disables open-in-view so mapping to a view model inside the service is a useful habit.

**Quest.** Replace the in-memory storage with a JPA-backed repository. Keep the service interface useful; if adapting it to Spring Data, a small adapter can implement your existing repository interface and delegate to the generated JPA repository. Add an entity ID, name, stock, minimum stock and maximum stock. Keep simple scalar fields at first. Add a search by name. Use H2 first so you can test without installing another database. Create sample data only if the repository is empty. Inspect a database query and identify the underlying table and primary key. Add a `@DataJpaTest` for your repository using the embedded database.

When you want persistence across restarts, create a separate local profile using `jdbc:h2:file:./data/guildhall` and change `spring.jpa.hibernate.ddl-auto` from `create-drop` to `update` for that development profile. Keep tests in memory so test runs do not erase your practice data. `update` is a learning convenience, not a production migration strategy; later learn Flyway or Liquibase and use explicit migrations. Do not put credentials or database files in Git.

**Acceptance.** Create and retrieve records through the real repository. A restart using the file profile retains data. The in-memory test profile still resets between runs. Explain why an application shutdown loses data when the JDBC URL uses `mem:`. If you decide to use PostgreSQL instead, use a separate database from Runeforge and configure the appropriate driver and connection settings.

## Milestone 5 — The quartermaster's form (POST, binding and redirects)

**Story.** The list is useful, but the clerk must add supplies without asking a developer to modify Java source.

A GET request displays the form. POST sends the user's entered values. Spring binds fields from the request into a form object. Do not blindly bind arbitrary user fields directly into a persistent entity. A separate form DTO makes it explicit which inputs the user can edit and avoids accidental updates of IDs or protected fields. A controller can validate a form, call the service, and redirect to the list on success. Post/Redirect/Get prevents a normal page refresh from resubmitting the same successful POST.

A form for an unrelated library app might be:

```html
<form th:action="@{/books}" th:object="${bookForm}" method="post">
    <label for="title">Title</label>
    <input id="title" th:field="*{title}" />
    <button type="submit">Add book</button>
</form>
```

`th:object` selects the form model attribute. `th:field` binds to a property, generating a matching input name and value. The form class must expose accessible bean-style getters/setters for ordinary mutable binding, or use an appropriate constructor binding pattern. A handler with `@ModelAttribute("bookForm") BookForm form` receives the bound values. The handler returns `"redirect:/books"` after successful saving; it returns the form template when redisplaying invalid input.

**Quest.** Implement a GET `/supplies/new` form and POST `/supplies` handler. Add name, stock, minimum and maximum input fields. Use an explicit form DTO. After successful creation, redirect to `/supplies`; after failure, redisplay the form and retain the submitted values. Add an edit form and handler that loads the existing ID on the server rather than trusting an arbitrary submitted ID.

**Acceptance.** A valid POST creates one record. Reloading the redirected list does not create another. An edit updates only allowed fields of an existing record. A missing ID is handled cleanly. No database calls occur inside the template.

## Milestone 6 — Protect the guild's invariants (validation and exceptions)

**Story.** The new form permits impossible entries: empty names, negative stock, and a minimum greater than the maximum. Prevent invalid states at the appropriate boundary.

Bean Validation handles declarative constraints on submitted values. `@NotBlank` validates a string; `@NotNull` rejects absence; `@Min(0)` rejects negative values. `@Min` alone normally permits null, so pair it with `@NotNull` when required. Use Integer in a form DTO when you need to distinguish a missing value from zero. `@Valid` asks Spring to validate the bound object. Put `BindingResult` immediately after the validated argument so the controller can inspect errors and redisplay the form. `th:errors` shows field errors.

An unrelated controller example:

```java
@PostMapping("/books")
public String add(@Valid @ModelAttribute("bookForm") BookForm form,
                  BindingResult errors) {
    if (errors.hasErrors()) return "book-form";
    library.add(form.getTitle());
    return "redirect:/books";
}
```

Bean Validation is not the entire business logic. Cross-field constraints such as minimum <= stock <= maximum and rules depending on database state belong in an explicit domain/service validation operation (or a custom validator where appropriate). Enforce business rules even if another caller skips the form. Use a named domain exception or structured result for a rejected action; a controller can translate it into a user-facing message rather than allow an expected error to become HTTP 500. For cross-field form errors, `BindingResult.reject` adds a global error and `rejectValue` attaches an error to a field. Do not log private data unnecessarily or expose stack traces to users.

**Quest.** Enforce the following rules: nonblank name, all quantities nonnegative, minimum <= maximum and stock within the inclusive range. Reject invalid input on create and edit. Add understandable field or global errors, including a numeric binding error. Write service tests for exact minimum and maximum, one below and one above, empty name and invalid ranges. Add MockMvc tests showing invalid POST redisplays the form without persisting data.

**Acceptance.** No invalid quantity can be stored through the application. The invalid form retains entered values and clearly indicates what to fix. Calling the service directly still enforces the domain rules. You can explain why client-side HTML `min` attributes alone are insufficient.

## Milestone 7 — Make the inventory useful (transactions and sales)

**Story.** Adventurers now purchase supplies. The guild must deduct a quantity only if the sale preserves the reserve stock. A rejected sale must not alter inventory.

A transaction groups database operations as a unit. In Spring, `@Transactional` on an appropriate service method establishes a transaction when called through the managed proxy. A runtime exception normally causes rollback by default, while checked exceptions may require explicit rollback configuration. Calling a transactional method from another method on the same instance can bypass proxy interception. Keep the transaction boundary on the public use case. A transaction is not automatically enough to prevent every concurrency race; a read followed by a write can still conflict with another request. Optimistic locking with `@Version` or an appropriate database locking/atomic update strategy becomes important when concurrent requests are allowed.

For this local learning project, test the sequential business rule before tackling concurrency. Separate the calculation of whether a sale is permitted from the actual persistence step. Return a meaningful result or throw a domain exception on invalid requests. The HTTP handler should use POST for a sale, not GET. Redirect on success, and display a useful error on failure. Avoid directly manipulating a record from a template or client-side script.

**Quest.** Add a buy/reserve form or button with quantity. Implement a service method that loads the supply, validates positive requested quantity, rejects sales that would leave stock below minimum, and updates the quantity for successful sales. Add tests proving the exact minimum is allowed and an invalid sale leaves the quantity unchanged. Extend the UI with a stock status label and an optional search. If you add a delete feature, use POST or DELETE and confirm intent; never delete on GET.

**Acceptance.** With stock 10 and reserve 2, a sale of 8 leaves 2 and succeeds; a sale of 9 fails without changing the stock. The quantity and UI agree after a refresh. Explain where the transaction starts and why its scope includes both loading and updating the record.

## Milestone 8 — The Trial of Assurance (testing and debugging)

**Story.** The guild is preparing to hand its new software to other clerks. Before trusting it, demonstrate that its most important behavior is reproducible.

Different tests answer different questions. A pure JUnit service test checks domain logic quickly, using a fake or mock collaborator. A `@DataJpaTest` checks persistence mappings and repository queries. A `@WebMvcTest` focuses on routing, binding, rendering and controller behavior with collaborators supplied as test doubles. A `@SpringBootTest` loads the actual application context and checks larger integration behavior. Do not make every test an expensive full-context test; choose the smallest useful boundary. The starter includes one integration-style welcome test using MockMvc.

A small JUnit test in a different domain:

```java
@Test
void rejectsBorrowingAnUnknownBook() {
    BookLookup missing = isbn -> false;
    LendingService service = new LendingService(missing);
    assertFalse(service.mayBorrow("missing"));
}
```

The test arranges its dependency, calls the behavior and checks an observable outcome. Prefer descriptive test names. For a failing Spring request, inspect the status, then logs, then the mapped method and its collaborators. A 404 may indicate a route mismatch; a 400 may indicate binding/validation; a 500 usually requires reading the exception and stack trace. Follow the first relevant application frame rather than guessing from the last line.

**Quest.** Write tests for valid create, invalid create, edit, a missing item, minimum/maximum boundaries, successful purchase, insufficient stock and unchanged state after rejection. Run `mvn test` and intentionally break one business rule to confirm that an appropriate test fails; restore it. Add a README with startup commands, project layout, assumptions, and how to run tests. Commit the work in small reviewed commits.

**Acceptance.** The test suite passes from a clean checkout after dependencies are installed. You can explain the flow from HTTP request to database update and back to the rendered page. You can modify a rule without changing unrelated components. This is the skill D287 needs: understanding and extending an existing Spring application, not merely building one from scratch.

## Milestone 9 — Beyond the guildhall (optional REST and Angular bridge)

You already know Angular. Build a small REST controller for read-only supply data, returning DTOs instead of persistent entities. Compare `@RestController` and the view-rendering controller you already wrote. Use curl or an HTTP client to inspect JSON, status codes and error responses. Decide whether the same service can serve both clients. Then, if desired, create an Angular component that consumes the REST endpoint, using an Angular dev proxy to avoid unnecessary cross-origin configuration. This is optional; prioritize the server-rendered UI and your actual D287 requirements first. Later backend courses can build on this distinction.

## Final self-assessment

Before moving to WGU's provided project, without copying from the practice project, explain:

1. How Maven, Spring Framework, Spring Boot, Spring MVC, Thymeleaf, JPA, Hibernate and the database fit together.
2. Why Spring can inject a service through its constructor and how to test it without Spring.
3. What the controller receives in GET versus POST and how model attributes become HTML.
4. How a form error differs from a business invariant violation and why both matter.
5. What a transaction protects and what concurrency can still break.
6. Which tests verify business logic versus web binding and persistence.
7. How you would explore an unfamiliar starter application before changing it.

Use these explanations as your own notes. The real course may use a particular project structure, version or rubric; follow that version and verify the current instructions rather than assuming this practice specification is identical.

### Official references

- Spring Boot first application: https://docs.spring.io/spring-boot/3.5/tutorial/first-application/index.html
- Serving web content with MVC: https://spring.io/guides/gs/serving-web-content
- Accessing data with JPA: https://spring.io/guides/gs/accessing-data-jpa/
- Validating form input: https://spring.io/guides/gs/validating-form-input/
- Spring testing documentation: https://docs.spring.io/spring-boot/reference/testing/index.html
- Spring Initializr: https://start.spring.io/
