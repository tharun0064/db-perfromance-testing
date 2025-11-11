# Oracle Load Testing - EC2 Deployment Guide

This guide explains how to deploy the Oracle Database load testing environment on an AWS EC2 instance.

## EC2 Instance Requirements

### Recommended Instance Type
- **Instance Type**: `t3.xlarge` or larger (minimum: `t3.large`)
- **vCPUs**: 4 or more
- **Memory**: 16 GB or more (minimum: 8 GB)
- **Storage**: 30 GB SSD (gp3 recommended)
- **OS**: Amazon Linux 2023, Ubuntu 22.04 LTS, or Amazon Linux 2

### Why These Specs?
- Oracle XE requires ~2-4 GB RAM
- Application + K6 load testing: ~2 GB RAM
- Docker overhead: ~1-2 GB RAM
- Buffer for OS and other processes: ~2 GB RAM

## Step-by-Step Setup

### 1. Launch EC2 Instance

```bash
# Using AWS CLI (or use AWS Console)
aws ec2 run-instances \
  --image-id ami-xxxxxxxxx \
  --instance-type t3.xlarge \
  --key-name your-key-pair \
  --security-group-ids sg-xxxxxxxxx \
  --subnet-id subnet-xxxxxxxxx \
  --block-device-mappings '[{"DeviceName":"/dev/xvda","Ebs":{"VolumeSize":30,"VolumeType":"gp3"}}]' \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=oracle-load-test}]'
```

### 2. Configure Security Group

Open the following ports in your security group:

| Port | Protocol | Purpose | Source |
|------|----------|---------|--------|
| 22 | TCP | SSH | Your IP |
| 1521 | TCP | Oracle Database | Your IP / VPC |
| 3000 | TCP | Application API | Your IP / VPC |
| 5500 | TCP | Oracle EM Express (optional) | Your IP |

**Note**: For production testing, restrict sources to your IP or VPC CIDR blocks.

### 3. Connect to EC2 Instance

```bash
ssh -i your-key.pem ec2-user@your-ec2-public-ip
# OR for Ubuntu
ssh -i your-key.pem ubuntu@your-ec2-public-ip
```

### 4. Install Docker and Docker Compose

#### For Amazon Linux 2023 / Amazon Linux 2:
```bash
# Update system
sudo yum update -y

# Install Docker
sudo yum install -y docker

# Start Docker service
sudo systemctl start docker
sudo systemctl enable docker

# Add user to docker group
sudo usermod -aG docker $USER

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Logout and login again for group changes
exit
# SSH back in
```

#### For Ubuntu 22.04:
```bash
# Update system
sudo apt-get update
sudo apt-get upgrade -y

# Install Docker
sudo apt-get install -y docker.io docker-compose

# Start Docker service
sudo systemctl start docker
sudo systemctl enable docker

# Add user to docker group
sudo usermod -aG docker $USER

# Logout and login again
exit
# SSH back in
```

### 5. Verify Docker Installation

```bash
docker --version
docker-compose --version
docker ps
```

### 6. Clone or Upload the Repository

#### Option A: Clone from Git
```bash
git clone https://github.com/shivanikash/db-perfromance-testing.git
cd db-perfromance-testing/oracle-app
```

#### Option B: Upload via SCP
```bash
# From your local machine
scp -i your-key.pem -r oracle-app ec2-user@your-ec2-public-ip:~/
```

#### Option C: Create Archive and Upload
```bash
# On your local machine
cd db-perfromance-testing
tar -czf oracle-app.tar.gz oracle-app/

# Upload to EC2
scp -i your-key.pem oracle-app.tar.gz ec2-user@your-ec2-public-ip:~/

# On EC2, extract
ssh -i your-key.pem ec2-user@your-ec2-public-ip
tar -xzf oracle-app.tar.gz
cd oracle-app
```

### 7. Configure Environment Variables

```bash
# Copy example env file
cp .env.example .env

# Edit .env with your New Relic license key
nano .env
# or
vi .env
```

Update these values:
```env
NEW_RELIC_LICENSE_KEY=your_actual_license_key_here
NEW_RELIC_APP_NAME=Oracle-Production-App-EC2
```

### 8. Increase System Limits for Oracle

Oracle requires specific kernel parameters. Add these settings:

```bash
# Edit sysctl.conf
sudo vi /etc/sysctl.conf
```

Add these lines:
```
fs.file-max = 6815744
kernel.sem = 250 32000 100 128
kernel.shmall = 1073741824
kernel.shmmax = 4398046511104
net.core.rmem_default = 262144
net.core.rmem_max = 4194304
net.core.wmem_default = 262144
net.core.wmem_max = 1048576
```

Apply changes:
```bash
sudo sysctl -p
```

### 9. Start the Environment

```bash
# Make scripts executable
chmod +x cleanup.sh start.sh

# Start everything
./start.sh

# OR manually
docker-compose up -d
```

### 10. Monitor the Startup

```bash
# Watch all logs
docker-compose logs -f

# Watch specific service
docker-compose logs -f oracle-db
docker-compose logs -f oracle-app
docker-compose logs -f k6

# Check container status
docker-compose ps
```

### 11. Verify Everything is Running

```bash
# Check health endpoint
curl http://localhost:3000/health

# Check connection pool stats
curl http://localhost:3000/api/pool/stats

# Check containers
docker ps

# Expected output: 4 containers running
# - oracle-xe (Oracle Database)
# - oracle-app (Node.js application)
# - oracle-scheduler (Background jobs)
# - oracle-k6-load (K6 load testing)
```

## Accessing Services

### From Your Local Machine

If you want to access the services from your local machine, you can use SSH tunneling:

```bash
# Tunnel Oracle Database
ssh -i your-key.pem -L 1521:localhost:1521 ec2-user@your-ec2-public-ip

# Tunnel Application
ssh -i your-key.pem -L 3000:localhost:3000 ec2-user@your-ec2-public-ip

# Tunnel Oracle EM Express
ssh -i your-key.pem -L 5500:localhost:5500 ec2-user@your-ec2-public-ip
```

Then access from your local machine:
- Application: http://localhost:3000
- Oracle EM: https://localhost:5500/em

### Connect to Oracle Database

```bash
# From EC2 instance
docker exec -it oracle-xe sqlplus app_user/AppUser123@//localhost:1521/XEPDB1

# From local machine (via tunnel)
sqlplus app_user/AppUser123@//localhost:1521/XEPDB1
```

## Monitoring & Troubleshooting

### Check Docker Resources

```bash
# View resource usage
docker stats

# Check disk usage
docker system df
df -h
```

### Common Issues

#### 1. Oracle Database Won't Start
```bash
# Check logs
docker logs oracle-xe

# Check available memory
free -h

# Oracle needs at least 2GB RAM
# If needed, create swap space:
sudo dd if=/dev/zero of=/swapfile bs=1G count=4
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
```

#### 2. Out of Disk Space
```bash
# Check disk usage
df -h

# Clean up Docker
docker system prune -a
docker volume prune
```

#### 3. Connection Timeout
```bash
# Check if ports are listening
sudo netstat -tlnp | grep -E '1521|3000'

# Check security group rules in AWS Console
# Ensure your IP is whitelisted
```

#### 4. High CPU Usage
```bash
# Check which container is using CPU
docker stats

# Reduce K6 load - edit k6/load-test.js
# Lower the target VUs in stages
```

## Running in Background

### Use Screen or tmux

```bash
# Install screen
sudo yum install -y screen  # Amazon Linux
sudo apt-get install -y screen  # Ubuntu

# Start a screen session
screen -S oracle-load

# Start docker compose
docker-compose up

# Detach: Press Ctrl+A, then D

# Reattach later
screen -r oracle-load

# List sessions
screen -ls
```

### Using Docker Compose Daemon Mode

```bash
# Start in background
docker-compose up -d

# View logs
docker-compose logs -f

# Stop
docker-compose down
```

## Stopping the Environment

```bash
# Stop all containers
docker-compose down

# Stop and remove volumes (clean slate)
./cleanup.sh
```

## Cost Optimization

### Running Costs (Approximate)
- **t3.xlarge**: ~$0.166/hour (~$120/month)
- **t3.large**: ~$0.083/hour (~$60/month)
- **Storage (30GB gp3)**: ~$2.40/month

### Tips to Reduce Costs
1. **Stop when not testing**: `docker-compose down` and stop EC2 instance
2. **Use Spot Instances**: Save up to 70% (but can be interrupted)
3. **Schedule with CloudWatch**: Auto-start/stop during business hours
4. **Use t3a instances**: AMD-based, slightly cheaper

### Auto-Stop Script

```bash
# Create auto-stop script
cat > ~/auto-stop.sh << 'EOF'
#!/bin/bash
# Stop after 2 hours
sleep 7200
cd ~/oracle-app
docker-compose down
EOF

chmod +x ~/auto-stop.sh

# Run in background
nohup ~/auto-stop.sh > /dev/null 2>&1 &
```

## Performance Tuning for EC2

### Optimize Docker Settings

Create `/etc/docker/daemon.json`:
```json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  },
  "storage-driver": "overlay2"
}
```

Restart Docker:
```bash
sudo systemctl restart docker
```

### Monitor System Resources

```bash
# Install monitoring tools
sudo yum install -y htop iotop  # Amazon Linux
sudo apt-get install -y htop iotop  # Ubuntu

# Real-time monitoring
htop

# I/O monitoring
sudo iotop
```

## New Relic Monitoring

### View Metrics in New Relic

1. **APM**: Application performance metrics
2. **Infrastructure**: EC2 host metrics (optional, requires NR Infrastructure agent)
3. **Logs**: Application and database logs
4. **Custom Dashboards**: Create dashboards for Oracle metrics

### Install New Relic Infrastructure Agent (Optional)

```bash
curl -Ls https://download.newrelic.com/install/newrelic-cli/scripts/install.sh | bash
sudo NEW_RELIC_API_KEY=YOUR_API_KEY NEW_RELIC_ACCOUNT_ID=YOUR_ACCOUNT_ID /usr/local/bin/newrelic install
```

## Backup and Recovery

### Export Docker Volumes

```bash
# Backup Oracle data
docker run --rm \
  --volumes-from oracle-xe \
  -v $(pwd):/backup \
  busybox \
  tar czf /backup/oracle-data-backup.tar.gz /opt/oracle/oradata
```

### Restore from Backup

```bash
# Create volume
docker volume create oracle-data

# Restore data
docker run --rm \
  -v oracle-data:/opt/oracle/oradata \
  -v $(pwd):/backup \
  busybox \
  tar xzf /backup/oracle-data-backup.tar.gz
```

## Cleanup

### Complete Cleanup

```bash
# Stop and remove everything
cd ~/oracle-app
./cleanup.sh

# Remove Docker images
docker rmi $(docker images -q)

# Remove all volumes
docker volume prune -f

# Clean system
docker system prune -af
```

### Terminate EC2 Instance

```bash
# From AWS CLI
aws ec2 terminate-instances --instance-ids i-xxxxxxxxx

# Or use AWS Console
```

## Support & Troubleshooting

If you encounter issues:

1. Check container logs: `docker-compose logs -f [service-name]`
2. Verify system resources: `free -h`, `df -h`
3. Check security groups and network connectivity
4. Review New Relic APM for application-level errors
5. Ensure Docker and Docker Compose are properly installed

---

**Remember**: This generates significant load. Monitor your costs and stop instances when not actively testing!
