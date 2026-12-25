#!/bin/bash
# Put the throwaway database back to its saved clean state (stop the test server first).
docker exec school-ms-testdb psql -U postgres -q -c "DROP DATABASE IF EXISTS school_test_db WITH (FORCE)" -c "CREATE DATABASE school_test_db TEMPLATE school_tpl"
