import csv
from django.core.management.base import BaseCommand
from travel.models import Airport
import os

class Command(BaseCommand):
    help = 'Load airports from CSV'

    def handle(self, *args, **kwargs):
        csv_file_path = r'c:\Users\Admin\Desktop\travel\airports.csv'
        if not os.path.exists(csv_file_path):
            self.stdout.write(self.style.ERROR(f"File not found: {csv_file_path}"))
            return

        airports_to_create = []
        existing_codes = set(Airport.objects.values_list('iata_code', flat=True))
        
        with open(csv_file_path, newline='', encoding='utf-8') as csvfile:
            reader = csv.DictReader(csvfile)
            for row in reader:
                iata = row.get('iata_code', '').strip().upper()
                if not iata or iata in existing_codes:
                    continue
                
                try:
                    lat = float(row.get('latitude_deg', 0))
                    lon = float(row.get('longitude_deg', 0))
                except ValueError:
                    continue

                airports_to_create.append(Airport(
                    iata_code=iata,
                    name=row.get('name', '')[:200],
                    latitude=lat,
                    longitude=lon,
                    municipality=row.get('municipality', '')[:200],
                    country=row.get('iso_country', '')[:10]
                ))
                existing_codes.add(iata)

        if airports_to_create:
            # Bulk create in batches to save memory
            batch_size = 1000
            for i in range(0, len(airports_to_create), batch_size):
                Airport.objects.bulk_create(airports_to_create[i:i+batch_size])
                self.stdout.write(f"Created {i+len(airports_to_create[i:i+batch_size])} / {len(airports_to_create)} airports")
            
            self.stdout.write(self.style.SUCCESS(f'Successfully loaded {len(airports_to_create)} airports'))
        else:
            self.stdout.write(self.style.SUCCESS('No new airports to load'))
